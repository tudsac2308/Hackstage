"""Next-wave learning loop: score clip metrics, extract insights, generate wave N+1."""

from __future__ import annotations

import logging
from collections import defaultdict
from dataclasses import dataclass
from uuid import uuid4

from pydantic import BaseModel, Field

from broll import load_broll_index
from concepts import (
    ALL_FORMATS,
    SYSTEM_PROMPT as CONCEPTS_SYSTEM_PROMPT,
    _fallback_concepts,
    build_song_summary,
    format_broll_catalog,
    sanitize_concept_draft,
)
from gemini_client import generate_structured
from models import (
    Clip,
    Concept,
    ConceptDraft,
    Format,
    Hook,
    NextWaveResponse,
    Project,
    WaveInsight,
    WaveWinner,
)

logger = logging.getLogger(__name__)


@dataclass
class ScoredClip:
    clip: Clip
    concept: Concept
    score: float
    views_norm: float
    shares_norm: float
    watch_pct: float


class _GeminiNextWavePayload(BaseModel):
    insight: WaveInsight
    concepts: list[ConceptDraft] = Field(default_factory=list)


def _score_clips(concepts: list[Concept], clips: list[Clip]) -> list[ScoredClip]:
    """Score each clip with metrics: views_norm + 2 * shares_norm + avg_watch_pct."""
    concept_by_id = {c.id: c for c in concepts}
    paired: list[tuple[Clip, Concept]] = []
    for clip in clips:
        if clip.metrics is None:
            continue
        concept = concept_by_id.get(clip.concept_id)
        if concept is not None:
            paired.append((clip, concept))

    if not paired:
        return []

    max_views = max((max(0, clip.metrics.views) for clip, _ in paired if clip.metrics), default=1) or 1
    max_shares = max((max(0, clip.metrics.shares) for clip, _ in paired if clip.metrics), default=1) or 1

    scored: list[ScoredClip] = []
    for clip, concept in paired:
        m = clip.metrics
        assert m is not None
        views_norm = max(0, m.views) / max_views
        shares_norm = max(0, m.shares) / max_shares
        watch_pct = float(m.avg_watch_pct) if m.avg_watch_pct is not None else 0.5
        watch_pct = max(0.0, min(1.0, watch_pct))
        total = round(views_norm + 2.0 * shares_norm + watch_pct, 4)
        scored.append(
            ScoredClip(
                clip=clip,
                concept=concept,
                score=total,
                views_norm=round(views_norm, 3),
                shares_norm=round(shares_norm, 3),
                watch_pct=round(watch_pct, 3),
            )
        )

    scored.sort(key=lambda s: s.score, reverse=True)
    return scored


def _aggregate_performance(
    scored: list[ScoredClip],
    fallback_format: Format,
    fallback_hook_id: str,
) -> tuple[dict[Format, float], dict[str, float], Format, str]:
    fmt_scores: dict[Format, list[float]] = defaultdict(list)
    hook_scores: dict[str, list[float]] = defaultdict(list)

    for item in scored:
        fmt_scores[item.concept.format].append(item.score)
        hook_scores[item.concept.hook_id].append(item.score)

    fmt_avg: dict[Format, float] = {
        fmt: round(sum(vals) / len(vals), 3) for fmt, vals in fmt_scores.items()
    }
    hook_avg: dict[str, float] = {
        hid: round(sum(vals) / len(vals), 3) for hid, vals in hook_scores.items()
    }

    best_format: Format = (
        max(fmt_avg.items(), key=lambda kv: kv[1])[0] if fmt_avg else fallback_format
    )
    best_hook_id: str = (
        max(hook_avg.items(), key=lambda kv: kv[1])[0] if hook_avg else fallback_hook_id
    )
    return fmt_avg, hook_avg, best_format, best_hook_id


def _attach_ids(drafts: list[ConceptDraft], project_id: str, wave: int) -> list[Concept]:
    return [
        Concept(
            id=uuid4().hex[:8],
            project_id=project_id,
            **draft.model_dump(exclude={"wave"}),
            wave=wave,
        )
        for draft in drafts
    ]


def generate_next_wave(
    project: Project,
    concepts: list[Concept],
    clips: list[Clip],
    n: int = 10,
) -> NextWaveResponse:
    """Analyze clip performance and generate WaveInsight + n next-wave concepts."""
    next_wave_num = max((c.wave for c in concepts), default=1) + 1
    all_hooks: list[Hook] = (
        list(project.analysis.hooks)
        if (project.analysis and project.analysis.hooks)
        else [Hook(id="h1", start=30.0, end=42.0, score=0.9, label="refren", lyrics="")]
    )
    fallback_format: Format = concepts[0].format if concepts else "pov"
    fallback_hook_id: str = all_hooks[0].id

    scored = _score_clips(concepts, clips)
    fmt_avg, hook_avg, best_format, best_hook_id = _aggregate_performance(
        scored, fallback_format, fallback_hook_id
    )

    broll_items = load_broll_index()
    song_terms = (
        (project.analysis.mood if project.analysis else [])
        + (project.analysis.themes if project.analysis else [])
        + [project.title, project.artist]
    )

    # Build concise performance table for Gemini
    perf_lines: list[str] = []
    for item in scored:
        m = item.clip.metrics
        assert m is not None
        overlay_preview = " / ".join(item.concept.overlay_text) or "(lyric slideshow)"
        watch_str = f"{m.avg_watch_pct * 100:.0f}%" if m.avg_watch_pct is not None else "n/a"
        perf_lines.append(
            f"- concept_id={item.concept.id} | format={item.concept.format} | hook={item.concept.hook_id} "
            f"| views={m.views}, likes={m.likes}, shares={m.shares}, comments={m.comments}, watch={watch_str} "
            f"| scor={item.score:.2f} | overlay=\"{overlay_preview}\" | caption=\"{item.concept.caption}\""
        )

    existing_overlays = [
        " / ".join(c.overlay_text) for c in concepts if c.overlay_text
    ]

    fmt_summary = ", ".join(f"{k}: {v:.2f}" for k, v in sorted(fmt_avg.items(), key=lambda x: -x[1])) or "fără date"
    hook_summary = ", ".join(f"{k}: {v:.2f}" for k, v in sorted(hook_avg.items(), key=lambda x: -x[1])) or "fără date"

    prompt = f"""Analizează rezultatele valului anterior și generează strategia + EXACT {n} concepte NOI pentru Valul {next_wave_num}.

{build_song_summary(project, all_hooks)}

Performanța clipurilor (scor = views normalizate + 2×shares normalizate + avg_watch_pct):
{chr(10).join(perf_lines) if perf_lines else "- Încă nu există metrici introduse; folosește cel mai bun hook și formate UGC cu retenție mare."}

Agregare scor mediu:
- Per format: {fmt_summary} -> Cel mai bun format: {best_format}
- Per hook: {hook_summary} -> Cel mai bun hook: {best_hook_id}

{format_broll_catalog(broll_items)}

Overlay-uri DEJA folosite (NU le repeta):
{chr(10).join(f"- {ov}" for ov in existing_overlays[:25]) if existing_overlays else "- (niciunul)"}

Cerințe stricte:
1. `insight`:
   - `winners`: 1-3 câștigători reali din lista de `concept_id` de mai sus (cu `why` scurt în română bazat pe cifre).
   - `best_format`: "{best_format}"
   - `best_hook_id`: "{best_hook_id}"
   - `summary`: 2-3 propoziții clare, acționabile, în română (ce format & hook au câștigat, ce a pierdut publicul, ce dublăm în Valul {next_wave_num}).
2. `concepts`: EXACT {n} concepte NOI cu `wave: {next_wave_num}`:
   - Cel puțin 65% din concepte să exploateze formatul câștigător (`{best_format}`) și hook-ul câștigător (`{best_hook_id}`), dar cu UNGHIURI NOI, proaspete, relatabile.
   - Restul ~35% pot combina hook-ul câștigător cu al doilea cel mai bun format sau variații de unghi.
   - Folosește DOAR ID-uri valide de `broll` și `reaction_face` din listele de mai sus.
"""

    valid_concept_ids = {c.id for c in concepts}
    valid_hook_ids = {h.id for h in all_hooks}

    try:
        payload = generate_structured(
            contents=prompt,
            response_schema=_GeminiNextWavePayload,
            system_instruction=CONCEPTS_SYSTEM_PROMPT,
            temperature=0.85,
        )

        # Sanitize insight
        winners = [w for w in payload.insight.winners if w.concept_id in valid_concept_ids][:3]
        if not winners and scored:
            top = scored[0]
            winners = [
                WaveWinner(
                    concept_id=top.concept.id,
                    why=f"Cel mai mare scor ({top.score:.2f}) cu {top.clip.metrics.views if top.clip.metrics else 0} views și {top.clip.metrics.shares if top.clip.metrics else 0} shares.",
                )
            ]

        insight = WaveInsight(
            winners=winners,
            best_format=best_format if payload.insight.best_format not in ALL_FORMATS else payload.insight.best_format,
            best_hook_id=payload.insight.best_hook_id if payload.insight.best_hook_id in valid_hook_ids else best_hook_id,
            summary=payload.insight.summary.strip()
            or f"Formatul {best_format} pe hook-ul {best_hook_id} câștigă clar. Valul {next_wave_num} dublează această direcție cu unghiuri noi.",
        )

        sanitized_drafts = [
            sanitize_concept_draft(
                draft=c,
                allowed_formats=ALL_FORMATS,
                valid_hooks=all_hooks,
                broll_items=broll_items,
                song_context_terms=song_terms,
                wave=next_wave_num,
            )
            for c in payload.concepts[:n]
        ]
        if len(sanitized_drafts) < n:
            missing = n - len(sanitized_drafts)
            focus_hooks = [h for h in all_hooks if h.id == best_hook_id] or all_hooks
            sanitized_drafts.extend(
                _fallback_concepts(
                    project, missing, [best_format], focus_hooks, broll_items, song_terms, wave=next_wave_num
                )
            )

        return NextWaveResponse(
            insight=insight,
            concepts=_attach_ids(sanitized_drafts, project.id, next_wave_num),
        )

    except Exception as exc:
        logger.warning("Gemini /next-wave failed, returning deterministic fallback: %s", exc)
        winners = []
        if scored:
            top = scored[0]
            m = top.clip.metrics
            winners.append(
                WaveWinner(
                    concept_id=top.concept.id,
                    why=(
                        f"Formatul {top.concept.format} pe {top.concept.hook_id} a obținut "
                        f"{m.views if m else 0} views și {m.shares if m else 0} shares."
                    ),
                )
            )
        insight = WaveInsight(
            winners=winners,
            best_format=best_format,
            best_hook_id=best_hook_id,
            summary=(
                f"Hook-ul {best_hook_id} în formatul {best_format} a avut cea mai bună performanță. "
                f"Valul {next_wave_num} concentrează variațiile pe această combinație câștigătoare cu unghiuri noi."
            ),
        )
        focus_hooks = [h for h in all_hooks if h.id == best_hook_id] or all_hooks
        drafts = _fallback_concepts(
            project, n, [best_format], focus_hooks, broll_items, song_terms, wave=next_wave_num
        )
        return NextWaveResponse(
            insight=insight,
            concepts=_attach_ids(drafts, project.id, next_wave_num),
        )
