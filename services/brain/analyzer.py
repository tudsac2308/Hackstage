"""Audio analysis pipeline: librosa signal features + Gemini multimodal refinement."""

from __future__ import annotations

import logging
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import librosa
import numpy as np
from pydantic import BaseModel, Field

from config import DATA_DIR, REPO_ROOT
from gemini_client import generate_structured_with_audio
from models import Hook, LyricLine, LyricWord, SongAnalysis

logger = logging.getLogger(__name__)

WAVEFORM_POINTS = 200
MIN_HOOK_SECONDS = 7.0
MAX_HOOK_SECONDS = 15.0
DEFAULT_HOOK_SECONDS = 12.0


@dataclass
class HookCandidate:
    start: float
    end: float
    librosa_score: float
    energy_score: float
    repetition_score: float


# --- Gemini structured output schema for /analyze ---


class _GeminiHookLine(BaseModel):
    offset_start: float = Field(description="Line start in seconds relative to start of this candidate segment (0..segment_len)")
    offset_end: float = Field(description="Line end in seconds relative to start of this candidate segment (0..segment_len)")
    text: str


class _GeminiHookEval(BaseModel):
    candidate_index: int = Field(description="0-based index of the candidate hook")
    label: str = Field(description="Short Romanian label: refren, drop, bridge, intro vocal, strofă")
    catchiness_score: float = Field(ge=0.0, le=1.0, description="TikTok viral catchiness 0..1")
    lyrics: str = Field(default="", description="Exact lyrics heard in this hook interval")
    lines: list[_GeminiHookLine] = Field(
        default_factory=list,
        description="Lyric lines inside this candidate with timestamps relative to the candidate start (0..duration)",
    )


class _GeminiAnalysisPayload(BaseModel):
    language: str = Field(default="ro", description="2-letter ISO code, e.g. ro, en")
    mood: list[str] = Field(default_factory=list, description="2-4 Romanian mood adjectives")
    themes: list[str] = Field(default_factory=list, description="2-4 short Romanian themes")
    hook_evaluations: list[_GeminiHookEval] = Field(default_factory=list)


def resolve_audio_path(raw_path: str) -> Path:
    """Resolve absolute, repo-relative, or /files/... audio paths cleanly."""
    candidate = Path(raw_path)
    if candidate.is_absolute() and candidate.exists():
        return candidate

    # Handle /files/{project_id}/song.mp3 style paths if passed by caller
    if raw_path.startswith("/files/"):
        rel = raw_path[len("/files/") :]
        for base in (DATA_DIR, REPO_ROOT / "assets"):
            p = (base / rel).resolve()
            if p.exists():
                return p

    for base in (REPO_ROOT, DATA_DIR):
        p = (base / raw_path).resolve()
        if p.exists():
            return p

    raise FileNotFoundError(f"Audio file not found: {raw_path}")


def _compute_waveform(rms: np.ndarray, num_points: int = WAVEFORM_POINTS) -> list[float]:
    """Downsample RMS envelope to num_points values normalized to 0..1."""
    if rms.size == 0:
        return [0.0] * num_points
    x_old = np.linspace(0.0, 1.0, num=rms.size)
    x_new = np.linspace(0.0, 1.0, num=num_points)
    interp = np.interp(x_new, x_old, rms)
    peak = float(np.max(interp))
    if peak > 1e-8:
        interp = interp / peak
    return [round(float(np.clip(v, 0.0, 1.0)), 3) for v in interp]


def _extract_hook_candidates(
    y: np.ndarray,
    sr: int,
    duration: float,
    rms: np.ndarray,
    hop_length: int,
    top_k: int = 5,
) -> list[HookCandidate]:
    """Find top_k 7-15s hook candidates using RMS energy + chroma self-similarity."""
    if duration <= MIN_HOOK_SECONDS:
        return [
            HookCandidate(
                start=0.0,
                end=round(duration, 2),
                librosa_score=0.8,
                energy_score=0.8,
                repetition_score=0.5,
            )
        ]

    # Aggregate energy & chroma into 1-second bins for fast self-similarity
    n_secs = max(1, int(np.floor(duration)))
    frame_times = librosa.frames_to_time(np.arange(rms.size), sr=sr, hop_length=hop_length)

    sec_energy = np.zeros(n_secs, dtype=np.float32)
    for sec in range(n_secs):
        mask = (frame_times >= sec) & (frame_times < sec + 1)
        if np.any(mask):
            sec_energy[sec] = float(np.mean(rms[mask]))

    if np.max(sec_energy) > 1e-8:
        sec_energy = sec_energy / np.max(sec_energy)

    # Chroma self-similarity highlights repeating choruses
    chroma = librosa.feature.chroma_stft(y=y, sr=sr, hop_length=hop_length)
    sec_chroma = np.zeros((chroma.shape[0], n_secs), dtype=np.float32)
    for sec in range(n_secs):
        mask = (frame_times >= sec) & (frame_times < sec + 1)
        if np.any(mask):
            sec_chroma[:, sec] = np.mean(chroma[:, mask], axis=1)

    norms = np.linalg.norm(sec_chroma, axis=0, keepdims=True)
    norms = np.where(norms > 1e-8, norms, 1.0)
    sec_chroma_norm = sec_chroma / norms

    sim_matrix = sec_chroma_norm.T @ sec_chroma_norm  # (n_secs, n_secs)

    # Mask out self-neighborhood (within +/- 8s) so we only reward real repetitions
    idx = np.arange(n_secs)
    far_mask = np.abs(idx[:, None] - idx[None, :]) >= 8
    sim_far = np.where(far_mask, sim_matrix, -1.0)

    sec_rep = np.zeros(n_secs, dtype=np.float32)
    if n_secs > 12:
        k_neighbors = min(6, max(2, n_secs // 20))
        for sec in range(n_secs):
            row = sim_far[sec]
            valid = row[row >= 0.0]
            if valid.size > 0:
                top_vals = np.sort(valid)[-k_neighbors:]
                sec_rep[sec] = float(np.mean(top_vals))
        rep_min, rep_max = float(np.min(sec_rep)), float(np.max(sec_rep))
        if rep_max - rep_min > 1e-6:
            sec_rep = (sec_rep - rep_min) / (rep_max - rep_min)

    # Sliding window of DEFAULT_HOOK_SECONDS (or shorter for short tracks)
    win_len = int(min(DEFAULT_HOOK_SECONDS, max(MIN_HOOK_SECONDS, duration * 0.4)))
    win_len = max(int(MIN_HOOK_SECONDS), min(int(MAX_HOOK_SECONDS), win_len))
    if win_len >= n_secs:
        return [
            HookCandidate(
                start=0.0,
                end=round(min(duration, MAX_HOOK_SECONDS), 2),
                librosa_score=0.85,
                energy_score=float(np.mean(sec_energy)),
                repetition_score=float(np.mean(sec_rep)),
            )
        ]

    # Onset / energy jump bonus rewards drops & chorus entrances
    energy_diff = np.diff(sec_energy, prepend=sec_energy[0])
    onset_bonus = np.clip(energy_diff, 0.0, 1.0)

    window_scores: list[tuple[float, int, float, float]] = []
    for start_s in range(0, n_secs - win_len + 1):
        end_s = start_s + win_len
        e_mean = float(np.mean(sec_energy[start_s:end_s]))
        r_mean = float(np.mean(sec_rep[start_s:end_s]))
        entrance = float(np.max(onset_bonus[start_s : min(end_s, start_s + 2)]))

        # Mild penalty on extreme intro/outro fades so chorus/drop wins ties
        pos_ratio = start_s / max(1, n_secs)
        pos_factor = 0.85 if (pos_ratio < 0.04 or pos_ratio > 0.88) else 1.0

        combined = pos_factor * (0.52 * e_mean + 0.38 * r_mean + 0.10 * entrance)
        window_scores.append((combined, start_s, e_mean, r_mean))

    window_scores.sort(key=lambda item: item[0], reverse=True)

    # Normalize librosa scores to 0.35..0.98 range for meaningful fusion with Gemini
    max_raw = window_scores[0][0] if window_scores else 1.0
    min_raw = window_scores[-1][0] if window_scores else 0.0
    span = max(max_raw - min_raw, 1e-6)

    selected: list[HookCandidate] = []
    # Keep candidate hooks strictly non-overlapping so we cover distinct sections (chorus 1, chorus 2, drop, intro)
    min_gap = win_len + 4 if n_secs >= 60 else max(win_len, 6)
    for raw_score, start_s, e_mean, r_mean in window_scores:
        if any(abs(start_s - c.start) < min_gap for c in selected):
            continue
        norm_score = 0.40 + 0.55 * ((raw_score - min_raw) / span)
        end_s = min(duration, float(start_s + win_len))
        selected.append(
            HookCandidate(
                start=round(float(start_s), 2),
                end=round(end_s, 2),
                librosa_score=round(float(np.clip(norm_score, 0.0, 1.0)), 3),
                energy_score=round(e_mean, 3),
                repetition_score=round(r_mean, 3),
            )
        )
        if len(selected) >= top_k:
            break

    return selected


def _clamp_hook_window(
    start: float,
    end: float,
    fallback_start: float,
    fallback_end: float,
    duration: float,
) -> tuple[float, float]:
    """Ensure refined hook stays within song bounds and 7-15s length."""
    if start < 0 or end <= start or end > duration + 0.5:
        return fallback_start, fallback_end
    start = max(0.0, min(start, duration))
    end = max(start, min(end, duration))
    length = end - start
    if duration >= MIN_HOOK_SECONDS:
        if length < MIN_HOOK_SECONDS:
            end = min(duration, start + MIN_HOOK_SECONDS)
            if end - start < MIN_HOOK_SECONDS:
                start = max(0.0, end - MIN_HOOK_SECONDS)
        elif length > MAX_HOOK_SECONDS:
            end = start + MAX_HOOK_SECONDS
    return round(start, 2), round(end, 2)


def _extract_lyrics_for_interval(lyrics: list[LyricLine], start: float, end: float) -> str:
    """Concatenate lyric lines overlapping [start, end] as a clean slash-separated string."""
    matched = [
        line.text.strip()
        for line in lyrics
        if line.end >= start - 0.5 and line.start <= end + 0.5 and line.text.strip()
    ]
    return " / ".join(matched)


def _fallback_label(idx: int, candidate: HookCandidate, duration: float) -> str:
    if idx == 0:
        return "refren"
    if candidate.start < min(20.0, duration * 0.15):
        return "intro vocal"
    if candidate.energy_score >= 0.75:
        return "drop"
    return "refren 2" if candidate.repetition_score >= 0.6 else "bridge"


def _splice_candidates_for_gemini(
    audio_file: Path,
    candidates: list[HookCandidate],
    out_mp3: Path,
    gap_sec: float = 0.5,
) -> tuple[Path, list[tuple[float, float]]]:
    """Extract and concatenate only the candidate hook windows into one tiny 16kHz mono MP3.

    Sending ~48s of candidate audio instead of a full 4-minute track makes Gemini ~5x faster
    and dramatically improves lyric timestamp accuracy inside each hook.
    """
    filter_parts: list[str] = []
    concat_inputs: list[str] = []
    splice_windows: list[tuple[float, float]] = []
    cursor = 0.0

    for i, c in enumerate(candidates):
        seg_len = max(1.0, c.end - c.start)
        filter_parts.append(
            f"[0:a]atrim=start={c.start:.2f}:end={c.end:.2f},asetpts=PTS-STARTPTS,"
            f"aformat=sample_rates=16000:channel_layouts=mono[s{i}]"
        )
        concat_inputs.append(f"[s{i}]")
        splice_windows.append((round(cursor, 2), round(cursor + seg_len, 2)))
        cursor += seg_len

        if i + 1 < len(candidates):
            filter_parts.append(
                f"anullsrc=r=16000:cl=mono:d={gap_sec:.2f}[g{i}]"
            )
            concat_inputs.append(f"[g{i}]")
            cursor += gap_sec

    n_inputs = len(concat_inputs)
    filter_parts.append(f"{''.join(concat_inputs)}concat=n={n_inputs}:v=0:a=1[aout]")
    filter_complex = ";".join(filter_parts)

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(audio_file),
            "-filter_complex",
            filter_complex,
            "-map",
            "[aout]",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            "48k",
            str(out_mp3),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return out_mp3, splice_windows


def _run_gemini_audio_analysis(
    audio_file: Path,
    duration: float,
    bpm: float,
    candidates: list[HookCandidate],
    lyrics_text: Optional[str],
) -> _GeminiAnalysisPayload:
    lyrics_hint = (
        f"\nVersuri furnizate de utilizator (folosește-le ca referință exactă):\n{lyrics_text.strip()}\n"
        if lyrics_text and lyrics_text.strip()
        else "\nNu au fost furnizate versuri; transcrie exact ce se aude în fiecare segment.\n"
    )

    system_instruction = (
        "Ești un analist muzical și strateg TikTok pentru muzică românească și internațională. "
        "Analizezi segmente audio dintr-o piesă și returnezi DOAR JSON conform schemei cerute. "
        "Toate etichetele (mood, themes, hook label) trebuie să fie în limba română naturală."
    )

    with tempfile.TemporaryDirectory(prefix="hooklab_audio_") as tmp:
        spliced_mp3, splice_windows = _splice_candidates_for_gemini(
            audio_file, candidates, Path(tmp) / "hooks_splice.mp3"
        )
        cand_lines = "\n".join(
            f"- Candidate {i}: în fișierul audio atașat se află între {sw[0]:.1f}s și {sw[1]:.1f}s "
            f"(durată segment {c.end - c.start:.1f}s, energy={c.energy_score:.2f}, repetition={c.repetition_score:.2f})"
            for i, (c, sw) in enumerate(zip(candidates, splice_windows))
        )
        prompt = f"""Fișierul audio atașat conține {len(candidates)} segmente candidate de hook tăiate dintr-o piesă (durată totală piesă: {duration:.1f}s, BPM: {bpm:.0f}), lipite unul după altul cu pauză scurtă de 0.5s între ele:
{cand_lines}
{lyrics_hint}
Cerințe stricte:
1. `language`: cod ISO de 2 litere al limbii piesei (ex: "ro", "en").
2. `mood`: 2-4 adjective în română (ex: ["melancolic", "nostalgic", "emoționant"]).
3. `themes`: 2-4 teme scurte în română (ex: ["dragoste pierdută", "dor", "nopți de vară"]).
4. `hook_evaluations`: evaluează FIECARE candidat (0..{len(candidates) - 1}) cu:
   - `candidate_index`
   - `label`: etichetă scurtă în română ("refren", "drop", "intro vocal", "bridge", "strofă")
   - `catchiness_score`: 0..1 cât de viral / memorabil e pe TikTok (refrenul principal merită scorul cel mai mare!)
   - `lyrics`: versurile exacte din acel segment (sau "" dacă e instrumental)
   - `lines`: 2-5 rânduri de versuri din acel segment, cu `offset_start` și `offset_end` ÎN SECUNDE RELATIVE LA ÎNCEPUTUL ACELUI CANDIDAT (de la 0.0 până la durata segmentului, ex: 0.0..12.0).
"""
        return generate_structured_with_audio(
            audio_path=spliced_mp3,
            prompt=prompt,
            response_schema=_GeminiAnalysisPayload,
            system_instruction=system_instruction,
            temperature=0.2,
        )


def _interpolate_words(text: str, start: float, end: float) -> list[LyricWord]:
    """Generate character-weighted word timestamps for smooth karaoke highlighting."""
    tokens = [tok for tok in text.split() if tok]
    if not tokens:
        return []
    span = max(0.2, end - start)
    weights = [max(1, len(tok)) for tok in tokens]
    total_w = sum(weights)
    cursor = start
    words: list[LyricWord] = []
    for tok, w in zip(tokens, weights):
        dur = span * (w / total_w)
        w_end = min(end, cursor + dur)
        words.append(LyricWord(start=round(cursor, 2), end=round(w_end, 2), text=tok))
        cursor = w_end
    return words


def analyze_song(audio_path: str, lyrics_text: Optional[str] = None) -> SongAnalysis:
    """Run full librosa + Gemini audio analysis and return SongAnalysis."""
    audio_file = resolve_audio_path(audio_path)

    sr = 22050
    hop_length = 512
    y, sr = librosa.load(str(audio_file), sr=sr, mono=True)
    duration = round(float(len(y) / sr), 2)

    if duration <= 0.0:
        raise ValueError("Audio file is empty or unreadable")

    # Tempo (BPM)
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr, hop_length=hop_length)
    bpm_val = float(np.atleast_1d(tempo)[0]) if np.size(tempo) else 120.0
    if not np.isfinite(bpm_val) or bpm_val <= 20.0:
        bpm_val = 120.0
    bpm = round(bpm_val, 1)

    # Waveform (200 normalized RMS values)
    rms = librosa.feature.rms(y=y, hop_length=hop_length)[0]
    waveform = _compute_waveform(rms, num_points=WAVEFORM_POINTS)

    # Librosa top-4 non-overlapping hook candidates (keeps spliced audio ~48s for fast Gemini analysis)
    candidates = _extract_hook_candidates(y, sr, duration, rms, hop_length, top_k=4)

    # Gemini multimodal refinement (graceful fallback to librosa-only if Gemini fails)
    gemini_result: Optional[_GeminiAnalysisPayload] = None
    try:
        gemini_result = _run_gemini_audio_analysis(
            audio_file=audio_file,
            duration=duration,
            bpm=bpm,
            candidates=candidates,
            lyrics_text=lyrics_text,
        )
    except Exception as exc:
        logger.warning("Gemini audio analysis failed, falling back to librosa-only: %s", exc)

    if gemini_result is None:
        hooks = [
            Hook(
                id=f"h{i + 1}",
                start=c.start,
                end=c.end,
                score=c.librosa_score,
                label=_fallback_label(i, c, duration),
                lyrics="",
            )
            for i, c in enumerate(candidates[:3])
        ]
        fallback_lyrics: list[LyricLine] = []
        if lyrics_text and lyrics_text.strip():
            raw_lines = [ln.strip() for ln in lyrics_text.splitlines() if ln.strip()]
            step = duration / max(1, len(raw_lines))
            for idx, text in enumerate(raw_lines):
                fallback_lyrics.append(
                    LyricLine(
                        start=round(idx * step, 2),
                        end=round(min(duration, (idx + 1) * step), 2),
                        text=text,
                    )
                )
        return SongAnalysis(
            duration=duration,
            bpm=bpm,
            mood=["energic", "modern"] if bpm >= 115 else ["melancolic", "chill"],
            themes=["vibe", "muzică"],
            language="ro",
            waveform=waveform,
            lyrics=fallback_lyrics,
            hooks=hooks,
        )

    # Map Gemini segment-relative lyric lines back to full-song timestamps + karaoke words[]
    eval_by_idx = {ev.candidate_index: ev for ev in gemini_result.hook_evaluations}
    lyrics_lines: list[LyricLine] = []
    merged_hooks: list[Hook] = []

    for idx, cand in enumerate(candidates):
        ev = eval_by_idx.get(idx)
        seg_len = max(1.0, cand.end - cand.start)
        if ev is not None:
            combined_score = round(
                float(np.clip(0.5 * cand.librosa_score + 0.5 * ev.catchiness_score, 0.0, 1.0)),
                3,
            )
            h_start, h_end = cand.start, cand.end
            h_label = ev.label.strip() or _fallback_label(idx, cand, duration)

            for ln in ev.lines:
                text = ln.text.strip()
                if not text:
                    continue
                rel_start = float(np.clip(ln.offset_start, 0.0, seg_len))
                rel_end = float(np.clip(ln.offset_end, rel_start, seg_len))
                if rel_end <= rel_start:
                    rel_end = min(seg_len, rel_start + 2.5)
                l_start = round(min(duration, cand.start + rel_start), 2)
                l_end = round(min(duration, cand.start + rel_end), 2)
                lyrics_lines.append(
                    LyricLine(
                        start=l_start,
                        end=l_end,
                        text=text,
                        words=_interpolate_words(text, l_start, l_end),
                    )
                )

            h_lyrics = ev.lyrics.strip() or _extract_lyrics_for_interval(lyrics_lines, h_start, h_end)
        else:
            combined_score = round(0.5 * cand.librosa_score + 0.25, 3)
            h_start, h_end = cand.start, cand.end
            h_label = _fallback_label(idx, cand, duration)
            h_lyrics = ""

        merged_hooks.append(
            Hook(
                id="",
                start=h_start,
                end=h_end,
                score=combined_score,
                label=h_label,
                lyrics=h_lyrics,
            )
        )

    merged_hooks.sort(key=lambda h: h.score, reverse=True)
    top_hooks: list[Hook] = []
    for rank, h in enumerate(merged_hooks[:3], start=1):
        top_hooks.append(h.model_copy(update={"id": f"h{rank}"}))

    # Guarantee every hook that has lyrics also has overlapping LyricLine + words[] entries
    # so apps/render's lyric_slideshow karaoke never renders an empty screen.
    for h in top_hooks:
        if not h.lyrics.strip():
            continue
        has_overlap = any(
            ln.end > h.start and ln.start < h.end for ln in lyrics_lines
        )
        if not has_overlap:
            segments = [s.strip() for s in h.lyrics.replace("\n", "/").split("/") if s.strip()]
            if not segments:
                segments = [h.lyrics.strip()]
            seg_dur = max(0.5, (h.end - h.start) / len(segments))
            for s_idx, seg_text in enumerate(segments):
                s_start = round(h.start + s_idx * seg_dur, 2)
                s_end = round(min(h.end, s_start + seg_dur), 2)
                lyrics_lines.append(
                    LyricLine(
                        start=s_start,
                        end=s_end,
                        text=seg_text,
                        words=_interpolate_words(seg_text, s_start, s_end),
                    )
                )
    lyrics_lines.sort(key=lambda item: item.start)

    mood = [m.strip() for m in gemini_result.mood if m.strip()][:5] or ["melancolic", "nostalgic"]
    themes = [t.strip() for t in gemini_result.themes if t.strip()][:5] or ["emoție", "vibe"]
    language = (gemini_result.language or "ro").strip().lower()[:5]

    return SongAnalysis(
        duration=duration,
        bpm=bpm,
        mood=mood,
        themes=themes,
        language=language,
        waveform=waveform,
        lyrics=lyrics_lines,
        hooks=top_hooks,
    )
