"""Fetch vertical video clips from TikTok / YouTube Shorts / video URLs using yt-dlp,
normalize them to 720x1280 30fps H.264 silent MP4 (6-8s) via ffmpeg, and auto-tag them
in Romanian using Gemini Flash into assets/broll/index.json.

Examples:
    # Fetch latest 8 clips from a TikTok or YouTube Shorts profile:
    services/brain/.venv/bin/python services/brain/scripts/fetch_broll.py \
        --url https://www.youtube.com/@GlobalRecords/shorts --limit 8 --prefix global

    # Fetch from TikTok profile:
    services/brain/.venv/bin/python services/brain/scripts/fetch_broll.py \
        --url https://www.tiktok.com/@globalrecords --limit 8 --prefix tiktok_gr

    # Fetch from a text file with one URL per line:
    services/brain/.venv/bin/python services/brain/scripts/fetch_broll.py \
        --urls-file assets/broll/urls.txt --prefix broll
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
BROLL_DIR = REPO_ROOT / "assets" / "broll"
INDEX_PATH = BROLL_DIR / "index.json"

if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from PIL import Image
import numpy as np
from google.genai import types  # noqa: E402
from gemini_client import generate_structured  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("hooklab.fetch_broll")


class _FrameTagging(BaseModel):
    kind: Literal["broll", "reaction"] = Field(
        description="Use 'reaction' if a close-up person's face/upper body reacting or listening to music dominates the frame; otherwise 'broll'."
    )
    has_burned_in_text: bool = Field(
        description="True if there is ANY visible text, captions, subtitles, TikTok UI, logos, or watermarks overlaid on the video frame."
    )
    is_cinematic_real_video: bool = Field(
        description="True if it looks like genuine real-world camera footage (not a meme screenshot, graphic slide, or ugly collage)."
    )
    tags: list[str] = Field(
        description="4-6 short lowercase Romanian mood/scene tags, e.g. ['oraș', 'noapte', 'club', 'energie']"
    )
    short_slug: str = Field(
        description="2-3 lowercase ASCII snake_case words describing the scene, e.g. 'stage_lights' or 'car_night'"
    )


def _probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return round(float(out), 2)


def _normalize_clip(src: Path, dst: Path, clip_duration: float = 7.0) -> float:
    """Center-crop/scale to 720x1280 30fps H.264 silent MP4, picking an active middle segment."""
    total_dur = _probe_duration(src)
    target_dur = min(clip_duration, max(3.0, total_dur))
    # Skip the first 1-2s intro if the video is long enough, to capture active motion
    start_sec = 0.0
    if total_dur > target_dur + 3.0:
        start_sec = round(min(2.5, (total_dur - target_dur) * 0.25), 2)

    vf = (
        "scale=720:1280:force_original_aspect_ratio=increase,"
        "crop=720:1280,"
        "eq=contrast=1.05:saturation=1.08,"
        "fps=30,"
        "format=yuv420p"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        str(start_sec),
        "-i",
        str(src),
        "-t",
        str(target_dur),
        "-vf",
        vf,
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "22",
        "-movflags",
        "+faststart",
        str(dst),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return _probe_duration(dst)


def _extract_frame_at(video_path: Path, ts: float, frame_path: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{ts:.2f}",
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-q:v",
            "3",
            str(frame_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def _extract_mid_frame(video_path: Path, frame_path: Path) -> None:
    dur = _probe_duration(video_path)
    _extract_frame_at(video_path, dur * 0.45, frame_path)


def _measure_motion(video_path: Path, tmp_dir: Path) -> float:
    """Measure real motion between 20% and 75% timestamps (rejects static slideshows)."""
    dur = _probe_duration(video_path)
    f1 = tmp_dir / f"m1_{video_path.stem}.jpg"
    f2 = tmp_dir / f"m2_{video_path.stem}.jpg"
    _extract_frame_at(video_path, dur * 0.2, f1)
    _extract_frame_at(video_path, dur * 0.75, f2)
    a1 = np.asarray(Image.open(f1).convert("RGB").resize((180, 320)), dtype=np.float32)
    a2 = np.asarray(Image.open(f2).convert("RGB").resize((180, 320)), dtype=np.float32)
    return float(np.mean(np.abs(a1 - a2)))


def _auto_tag_frame(frame_path: Path, title_hint: str = "") -> _FrameTagging:
    img_part = types.Part.from_bytes(data=frame_path.read_bytes(), mime_type="image/jpeg")
    prompt = (
        f"Ești un video editor profesionist care curăță o bibliotecă de b-roll 9:16 pentru TikTok. "
        f"Titlu sursă: {title_hint or 'necunoscut'}.\n"
        "Inspectează strict acest frame:\n"
        "- `has_burned_in_text`: true dacă există ORICE text suprapus, subtitrări, logo, watermark sau interfață pe imagine.\n"
        "- `is_cinematic_real_video`: true doar dacă e filmare reală estetică (nu screenshot, nu meme, nu grafică plată).\n"
        "- `kind`: 'reaction' dacă e un close-up cu o persoană reală ascultând muzică / reacționând / dansând, altfel 'broll'.\n"
        "- `tags`: 4-6 tag-uri scurte în română (mood, locație, atmosferă).\n"
        "- `short_slug`: 2-3 cuvinte ASCII snake_case pentru numele fișierului."
    )
    try:
        return generate_structured(
            contents=[img_part, prompt],
            response_schema=_FrameTagging,
            temperature=0.1,
            model="gemini-3.5-flash-lite",
        )
    except Exception as exc:
        logger.warning("Gemini auto-tagging failed (%s), skipping clip", exc)
        return _FrameTagging(
            kind="broll",
            has_burned_in_text=True,
            is_cinematic_real_video=False,
            tags=[],
            short_slug="reject",
        )


def _sanitize_slug(text: str) -> str:
    clean = re.sub(r"[^a-z0-9_]+", "_", text.lower()).strip("_")
    return clean[:28] or "clip"


def _download_with_ytdlp(url: str, out_dir: Path, limit: int, max_duration: int = 65) -> list[tuple[Path, str]]:
    """Download up to `limit` videos from a URL or channel/profile via yt-dlp."""
    ytdlp_bin = BRAIN_DIR / ".venv" / "bin" / "yt-dlp"
    cmd = [
        str(ytdlp_bin),
        "--no-warnings",
        "--ignore-errors",
        "--playlist-end",
        str(limit),
        "--match-filter",
        f"duration <= {max_duration}",
        "--format",
        "bestvideo[ext=mp4][height<=1280]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "--merge-output-format",
        "mp4",
        "--write-info-json",
        "-o",
        str(out_dir / "%(autonumber)03d_%(id)s.%(ext)s"),
        url,
    ]
    logger.info("Running yt-dlp on %s (limit=%d)...", url, limit)
    proc = subprocess.run(cmd, text=True, capture_output=True)
    if proc.returncode != 0 and not list(out_dir.glob("*.mp4")):
        logger.warning("yt-dlp stderr:\n%s", proc.stderr[-800:])

    results: list[tuple[Path, str]] = []
    for mp4 in sorted(out_dir.glob("*.mp4")):
        title = mp4.stem
        info_path = mp4.with_suffix(".info.json")
        if info_path.exists():
            try:
                meta = json.loads(info_path.read_text(encoding="utf-8"))
                title = meta.get("title") or meta.get("description", "")[:80] or title
            except Exception:
                pass
        results.append((mp4, title))
    return results


def _load_index() -> list[dict]:
    if INDEX_PATH.exists():
        try:
            data = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return data
        except Exception:
            pass
    return []


def _save_index(entries: list[dict]) -> None:
    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    INDEX_PATH.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & normalize b-roll clips via yt-dlp + Gemini tagging")
    parser.add_argument("--url", action="append", default=[], help="Video or profile/shorts URL (repeatable)")
    parser.add_argument("--urls-file", type=Path, default=None, help="Text file with one URL per line")
    parser.add_argument("--limit", type=int, default=6, help="Max clips to fetch per profile/playlist URL")
    parser.add_argument("--duration", type=float, default=7.0, help="Target clip length in seconds (default: 7.0)")
    parser.add_argument("--prefix", type=str, default="gr", help="Filename ID prefix (e.g. gr, tiktok, broll)")
    parser.add_argument("--kind", choices=["auto", "broll", "reaction"], default="auto", help="Force kind or auto-detect")
    parser.add_argument("--extra-tag", action="append", default=[], help="Extra Romanian tag to add to all fetched clips")
    args = parser.parse_args()

    urls: list[str] = list(args.url)
    if args.urls_file and args.urls_file.exists():
        for line in args.urls_file.read_text(encoding="utf-8").splitlines():
            clean = line.strip()
            if clean and not clean.startswith("#"):
                urls.append(clean)

    if not urls:
        logger.error("Provide at least one --url or --urls-file")
        return 1

    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    entries = _load_index()
    existing_ids = {e["id"] for e in entries}
    prefix = _sanitize_slug(args.prefix)

    added = 0
    with tempfile.TemporaryDirectory(prefix="hooklab_fetch_") as tmp:
        tmp_path = Path(tmp)
        for u_idx, url in enumerate(urls, start=1):
            sub_dir = tmp_path / f"src_{u_idx}"
            sub_dir.mkdir(parents=True, exist_ok=True)
            downloaded = _download_with_ytdlp(url, sub_dir, limit=args.limit)
            logger.info("Downloaded %d raw clip(s) from %s", len(downloaded), url)

            for raw_mp4, title_hint in downloaded:
                try:
                    tmp_norm = sub_dir / f"norm_{raw_mp4.name}"
                    dur = _normalize_clip(raw_mp4, tmp_norm, clip_duration=args.duration)

                    # Editorial quality gate 1: real motion check (rejects static photo slideshows)
                    motion_score = _measure_motion(tmp_norm, sub_dir)
                    if motion_score < 6.0:
                        logger.info("REJECT %s: too static (motion=%.1f < 6.0)", raw_mp4.name, motion_score)
                        continue

                    # Editorial quality gate 2: zero burned-in text / watermarks, real video footage
                    frame_jpg = sub_dir / f"frame_{raw_mp4.stem}.jpg"
                    _extract_mid_frame(tmp_norm, frame_jpg)
                    tag_info = _auto_tag_frame(frame_jpg, title_hint=title_hint)
                    if tag_info.has_burned_in_text or not tag_info.is_cinematic_real_video:
                        logger.info(
                            "REJECT %s: burned_text=%s cinematic=%s",
                            raw_mp4.name,
                            tag_info.has_burned_in_text,
                            tag_info.is_cinematic_real_video,
                        )
                        continue

                    kind = tag_info.kind if args.kind == "auto" else args.kind
                    slug = _sanitize_slug(tag_info.short_slug)

                    # Generate unique ID
                    seq = 1
                    while True:
                        clip_id = f"{prefix}_{slug}_{seq:02d}"
                        if clip_id not in existing_ids:
                            break
                        seq += 1

                    final_mp4 = BROLL_DIR / f"{clip_id}.mp4"
                    final_mp4.write_bytes(tmp_norm.read_bytes())

                    tags = []
                    for t in list(tag_info.tags) + list(args.extra_tag):
                        t_clean = t.strip().lower()
                        if t_clean and t_clean not in tags:
                            tags.append(t_clean)

                    entry = {
                        "id": clip_id,
                        "file": f"assets/broll/{final_mp4.name}",
                        "kind": kind,
                        "tags": tags,
                        "duration": dur,
                        "source": "other",
                    }
                    entries.append(entry)
                    existing_ids.add(clip_id)
                    added += 1
                    logger.info("Added %s (%s, %.1fs) tags=%s", clip_id, kind, dur, tags)
                except Exception as exc:
                    logger.warning("Skipping %s due to error: %s", raw_mp4.name, exc)

    _save_index(entries)
    logger.info("Done! Added %d clip(s). Total in index.json: %d", added, len(entries))
    return 0 if added > 0 else 2


if __name__ == "__main__":
    sys.exit(main())
