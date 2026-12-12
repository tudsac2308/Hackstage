"""Concept generation via Gemini with Romanian TikTok UGC prompt & b-roll validation."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field

from broll import load_broll_index, validate_broll_selection
from config import BRAIN_DIR
from gemini_client import generate_structured
from models import BrollItem, ConceptDraft, ConceptStyle, Format, Hook, Project

logger = logging.getLogger(__name__)

ALL_FORMATS: list[Format] = ["pov", "lyric_slideshow", "meme_text", "reaction_split"]
TRENDS_PATH: Path = BRAIN_DIR / "trends.json"


def _load_trends_context() -> str:
    """Load real crawled TikTok RO trends from trends.json if available."""
    if not TRENDS_PATH.exists():
        return ""
    try:
        data = json.loads(TRENDS_PATH.read_text(encoding="utf-8"))
        patterns = data.get("patterns") or []
        tone_rules = data.get("winning_tone_rules") or []
        top_tags = data.get("top_hashtags") or []
        total = data.get("total_posts_analyzed", 0)
        if not patterns:
            return ""

        pat_lines = "\n".join(
            f"- {p.get('name', '')}: {p.get('hook_structure', '')} ({p.get('why_it_works', '')})"
            for p in patterns[:6]
        )
        tone_str = "; ".join(tone_rules[:5])
        tags_str = ", ".join(top_tags[:12])
        return (
            f"\nDate REALE colectate de pe TikTok România ({total} postări analizate de pe Global Records, artiști RO, Beach Please, Selly):\n"
            f"Pattern-uri care chiar fac views acum:\n{pat_lines}\n"
            f"Reguli reale de ton: {tone_str}\n"
            f"Hashtag-uri reale cu tracțiune în RO: {tags_str}\n"
            "Adaptează STRICT unghiurile relevante pentru promovarea unei PIESE (autoironie, vulnerabilitate, culise, vibe, provocări muzicale — NU reduceri de bilete/promoții comerciale!) și explică în `rationale` legătura cu datele reale.\n"
        )
    except Exception as exc:
        logger.warning("Failed to load trends.json: %s", exc)
        return ""

SYSTEM_PROMPT = """Ești un strateg de conținut TikTok specializat în UGC pentru muzică românească.
Misiunea ta: să generezi concepte de clipuri scurte (7-15s) care par postate de oameni reali pe TikTok/Reels, NU de un label sau o agenție.

Reguli de aur pentru copy (ca un video editor TikTok cu experiență):
- Scrie în română naturală, colocvială, autentică de Gen Z / TikTok (ex: „3 dimineața și gândul tot acolo”, „încă îi verifici story-urile”, „versul ăsta lovește altfel”).
- INTERZIS clișee corporatiste („Descoperă noua piesă”, „Ascultă acum pe Spotify”, „Hit-ul verii”, „Nu rata”).
- Textele din `overlay_text` trebuie să fie FOARTE scurte, curate, punchy (fără pereți de text care acoperă clipul!): preferabil **1 singur rând** sau max 2 rânduri foarte scurte (**max 36–42 caractere pe rând**).
- Fiecare concept se leagă concret de versurile, mood-ul și temele piesei.
- Diversitate maximă: unghiuri emoționale/situaționale diferite, fără să repeți aceeași glumă de 10 ori.
- Hashtag-uri FĂRĂ simbolul `#` (ex: ["fyp", "pov", "muzicaromaneasca"]).

Formatele disponibile și reguli + exemple bune (few-shot):

1. `pov` — Montaj dinamic din 3-4 cadre video reale (tăieturi pe ritm la ~3s) + text scurt „POV: ...”.
   - `overlay_text`: 1-2 rânduri FOARTE scurte (max ~38 chars/rând).
   - `broll`: **3-4 ID-uri** diferite de tip `broll` din lista dată (pt. tăieturi dinamice, NU un singur cadru!).
   - `reaction_face`: null.
   - Exemple bune:
     * overlay_text: ["POV: e 3 AM și tot la el te gândești"], caption: "de ce mă fac așa 😭🎧", broll: ["broll_vibe_car_night_01", "broll_vibe_rain_reflection_01", "broll_vibe_clip_01"]
     * overlay_text: ["POV: drumul spre casă după ultima vară"], caption: "vara aia nu se mai întoarce 🌅", broll: ["broll_vibe_sunset_beach_01", "broll_vibe_sea_sunset_waves_01", "broll_vibe_car_night_01"]

2. `lyric_slideshow` — Cadrele video ale artistului + versurile sincronizate karaoke (cuvânt cu cuvânt).
   - `overlay_text`: [] (listă GOALĂ — versurile sunt randate automat din `lyrics`).
   - `broll`: [] (folosește clipurile/pozele artistului).
   - `reaction_face`: null.
   - `caption`: scurt, citabil, axat pe emoția versului.
   - Exemple bune:
     * overlay_text: [], caption: "versul ăsta mă termină de fiecare dată 💔", style: {"font": "serif", "text_position": "bottom", "theme": "dark"}
     * overlay_text: [], caption: "cine a scris versurile astea merită un hug 🥀", style: {"font": "handwritten", "text_position": "center", "theme": "dark"}

3. `meme_text` — Format meme TikTok: text scurt sus („dă tag cuiva care…”, „eu când…”) + montaj din 2 cadre video reale dedesubt.
   - `overlay_text`: 1-2 rânduri scurte (max ~38 caractere/rând).
   - `broll`: **2 ID-uri** valide de tip `broll` (pentru tăietură dinamică la mijlocul clipului).
   - `reaction_face`: null.
   - Exemple bune:
     * overlay_text: ["eu zicând că am trecut peste", "vs. piesa asta la 2 AM"], caption: "n-ai cum 💀🎧", style: {"font": "tiktok", "text_position": "top", "theme": "dark"}
     * overlay_text: ["dă tag cuiva care încă", "are playlist-ul vostru salvat"], caption: "trimite-i fără context 👇", style: {"font": "tiktok", "text_position": "top", "theme": "light"}

4. `reaction_split` — Ecran împărțit: sus clipul video al artistului, jos reacție video reală + setup ultra-scurt sus.
   - `overlay_text`: 1 singur rând scurt (max ~34 caractere).
   - `broll`: [] (listă goală).
   - `reaction_face`: OBLIGATORIU 1 ID valid de tip `reaction` din lista dată.
   - Exemple bune:
     * overlay_text: ["când intră refrenul prima dată"], caption: "piele de găină instant 😮‍💨", style: {"font": "serif", "text_position": "top", "theme": "dark"}
     * overlay_text: ["prima reacție la drop-ul ăsta"], caption: "nu mă așteptam 🤯", style: {"font": "tiktok", "text_position": "top", "theme": "dark"}
"""


class _GeminiConceptsPayload(BaseModel):
    concepts: list[ConceptDraft] = Field(default_factory=list)


def format_broll_catalog(items: list[BrollItem]) -> str:
    brolls = [it for it in items if it.kind == "broll"]
    reactions = [it for it in items if it.kind == "reaction"]

    broll_lines = [f"- {it.id} (tags: {', '.join(it.tags)})" for it in brolls]
    reaction_lines = [f"- {it.id} (tags: {', '.join(it.tags)})" for it in reactions]

    return (
        "Clipuri B-roll disponibile (pentru `pov` și `meme_text`):\n"
        + ("\n".join(broll_lines) if broll_lines else "- (niciunul)")
        + "\n\nClipuri Reaction disponibile (DOAR pentru `reaction_split` -> câmpul `reaction_face`):\n"
        + ("\n".join(reaction_lines) if reaction_lines else "- (niciunul)")
    )


def sanitize_concept_draft(
    draft: ConceptDraft,
    allowed_formats: list[Format],
    valid_hooks: list[Hook],
    broll_items: list[BrollItem],
    song_context_terms: list[str],
    wave: int = 1,
) -> ConceptDraft:
    """Validate and repair hook_id, format, broll/reaction IDs, hashtags, and text limits."""
    fmt: Format = draft.format if draft.format in allowed_formats else allowed_formats[0]

    valid_hook_ids = [h.id for h in valid_hooks]
    hook_id = draft.hook_id if draft.hook_id in valid_hook_ids else (valid_hook_ids[0] if valid_hook_ids else "h1")
    hook_obj = next((h for h in valid_hooks if h.id == hook_id), None)

    context_terms = list(song_context_terms)
    context_terms.extend(draft.overlay_text)
    context_terms.append(draft.caption)
    if hook_obj and hook_obj.lyrics:
        context_terms.append(hook_obj.lyrics)
    if hook_obj and hook_obj.label:
        context_terms.append(hook_obj.label)

    # Trim overlay_text cleanly (short punchy TikTok lines, never walls of text)
    cleaned_overlay = [line.strip()[:48] for line in draft.overlay_text if line.strip()][:2]

    # Enforce format-specific asset contracts with dynamic multi-cut pacing
    broll_ids: list[str] = []
    reaction_face: Optional[str] = None
    available_broll = sum(1 for it in broll_items if it.kind == "broll")

    if fmt == "pov":
        if not cleaned_overlay:
            cleaned_overlay = ["POV: asculți piesa asta la 2 AM"]
        broll_ids = validate_broll_selection(
            requested_ids=draft.broll,
            items=broll_items,
            kind="broll",
            context_terms=context_terms,
            min_count=min(3, max(1, available_broll)),
            max_count=4,
        )
    elif fmt == "meme_text":
        if not cleaned_overlay:
            cleaned_overlay = ["eu zicând că am trecut peste", "vs. piesa asta la 2 AM"]
        broll_ids = validate_broll_selection(
            requested_ids=draft.broll,
            items=broll_items,
            kind="broll",
            context_terms=context_terms,
            min_count=min(2, max(1, available_broll)),
            max_count=2,
        )
    elif fmt == "lyric_slideshow":
        cleaned_overlay = []
        broll_ids = []
    elif fmt == "reaction_split":
        if not cleaned_overlay:
            cleaned_overlay = ["când intră refrenul prima dată"]
        broll_ids = []
        requested_rf = [draft.reaction_face] if draft.reaction_face else []
        picked_rf = validate_broll_selection(
            requested_ids=requested_rf,
            items=broll_items,
            kind="reaction",
            context_terms=context_terms,
            min_count=1,
            max_count=1,
        )
        reaction_face = picked_rf[0] if picked_rf else None

    cleaned_hashtags = [
        tag.strip().lstrip("#").replace(" ", "")
        for tag in draft.hashtags
        if tag.strip().lstrip("#")
    ][:6]
    if not cleaned_hashtags:
        cleaned_hashtags = ["fyp", "muzicaromaneasca", fmt]

    return ConceptDraft(
        wave=wave,
        format=fmt,
        hook_id=hook_id,
        overlay_text=cleaned_overlay,
        caption=draft.caption.strip() or "piesa asta pe repeat 🎧",
        hashtags=cleaned_hashtags,
        broll=broll_ids,
        reaction_face=reaction_face,
        style=draft.style or ConceptStyle(),
        rationale=draft.rationale.strip() or "Concept UGC nativ potrivit cu mood-ul piesei.",
    )


def build_song_summary(project: Project, selected_hooks: list[Hook]) -> str:
    analysis = project.analysis
    if analysis is None:
        return f"Titlu: {project.title}\nArtist: {project.artist}\nHook-uri: h1"

    hook_lines = [
        f"- {h.id} ({h.label}, {h.start:.1f}s-{h.end:.1f}s, scor {h.score:.2f}): \"{h.lyrics}\""
        for h in selected_hooks
    ]
    return (
        f"Titlu: {project.title}\n"
        f"Artist: {project.artist}\n"
        f"BPM: {analysis.bpm:.0f} | Limbă: {analysis.language}\n"
        f"Mood: {', '.join(analysis.mood)}\n"
        f"Teme: {', '.join(analysis.themes)}\n"
        f"Hook-uri disponibile:\n" + "\n".join(hook_lines)
    )


def _fallback_concepts(
    project: Project,
    n: int,
    allowed_formats: list[Format],
    selected_hooks: list[Hook],
    broll_items: list[BrollItem],
    song_terms: list[str],
    wave: int = 1,
) -> list[ConceptDraft]:
    """Deterministic Romanian UGC fallback if Gemini is unreachable."""
    mood_word = (project.analysis.mood[0] if project.analysis and project.analysis.mood else "nostalgic")
    theme_word = (project.analysis.themes[0] if project.analysis and project.analysis.themes else "dor")

    templates: dict[Format, list[tuple[list[str], str, str, ConceptStyle]]] = {
        "pov": [
            (
                [f"POV: e 3 dimineața și te lovește vibe-ul ăsta {mood_word}"],
                "nu pot să opresc piesa asta 😭🎧",
                "POV nocturn relatabil aliniat cu mood-ul piesei.",
                ConceptStyle(font="tiktok", text_position="center", theme="dark"),
            ),
            (
                [f"POV: mergi singur spre casă cu gândul la {theme_word}"],
                "căști la maxim și ignor lumea 🌙",
                "Scenă cotidiană cu retenție mare pe refren.",
                ConceptStyle(font="tiktok", text_position="center", theme="dark"),
            ),
        ],
        "lyric_slideshow": [
            (
                [],
                "versul ăsta lovește exact unde doare 💔",
                "Versurile citabile pe pozele artistului cresc salvările.",
                ConceptStyle(font="serif", text_position="bottom", theme="dark"),
            ),
            (
                [],
                "spune-mi că nu doar pe mine mă prinde refrenul ăsta 🥀",
                "Slideshow karaoke nativ pentru recunoașterea artistului.",
                ConceptStyle(font="handwritten", text_position="center", theme="dark"),
            ),
        ],
        "meme_text": [
            (
                ["dă tag cuiva care", "încă nu a trecut peste"],
                "trimite-i fără context 👇💀",
                "Format 'tag someone' optimizat pentru share-uri.",
                ConceptStyle(font="tiktok", text_position="top", theme="light"),
            ),
            (
                ["eu: nu mai ascult piese de genul", "tot eu după 10 secunde:"],
                "de fiecare dată la fel 🎧",
                "Autoironie TikTok cu b-roll ușor de urmărit.",
                ConceptStyle(font="tiktok", text_position="top", theme="dark"),
            ),
        ],
        "reaction_split": [
            (
                ["când intră hook-ul și nu te așteptai"],
                "ok dar chiar e bună rău 🤯",
                "Split cu reacție expresivă oprește scroll-ul în primele 2s.",
                ConceptStyle(font="tiktok", text_position="top", theme="dark"),
            ),
            (
                ["prima oară când auzi refrenul ăsta la căști"],
                "piele de găină instant 😮‍💨",
                "Reacție autentică sincronizată pe intrarea refrenului.",
                ConceptStyle(font="tiktok", text_position="top", theme="dark"),
            ),
        ],
    }

    results: list[ConceptDraft] = []
    for i in range(n):
        fmt = allowed_formats[i % len(allowed_formats)]
        hook = selected_hooks[i % len(selected_hooks)]
        bank = templates[fmt]
        overlay, caption, rationale, style = bank[(i // len(allowed_formats)) % len(bank)]
        raw_draft = ConceptDraft(
            wave=wave,
            format=fmt,
            hook_id=hook.id,
            overlay_text=list(overlay),
            caption=caption,
            hashtags=["fyp", "muzicaromaneasca", fmt, "viralro"],
            broll=[],
            reaction_face=None,
            style=style,
            rationale=rationale,
        )
        results.append(
            sanitize_concept_draft(
                draft=raw_draft,
                allowed_formats=allowed_formats,
                valid_hooks=selected_hooks,
                broll_items=broll_items,
                song_context_terms=song_terms,
                wave=wave,
            )
        )
    return results


def generate_concepts(
    project: Project,
    n: int = 10,
    formats: Optional[list[Format]] = None,
    hook_ids: Optional[list[str]] = None,
) -> list[ConceptDraft]:
    """Generate n diverse Romanian UGC concepts for a project using Gemini."""
    allowed_formats: list[Format] = [f for f in (formats or ALL_FORMATS) if f in ALL_FORMATS] or list(ALL_FORMATS)

    all_hooks: list[Hook] = list(project.analysis.hooks) if (project.analysis and project.analysis.hooks) else [
        Hook(id="h1", start=30.0, end=42.0, score=0.9, label="refren", lyrics="")
    ]
    if hook_ids:
        selected_hooks = [h for h in all_hooks if h.id in hook_ids] or all_hooks
    else:
        selected_hooks = all_hooks

    broll_items = load_broll_index()
    song_terms = (
        (project.analysis.mood if project.analysis else [])
        + (project.analysis.themes if project.analysis else [])
        + [project.title, project.artist]
    )

    trends_context = _load_trends_context()

    prompt = f"""Generează EXACT {n} concepte UGC diferite pentru această piesă.

{build_song_summary(project, selected_hooks)}
{trends_context}
Formate permise (distribuie echilibrat cele {n} concepte între ele): {', '.join(allowed_formats)}
Hook-uri permise: {', '.join(h.id for h in selected_hooks)}

{format_broll_catalog(broll_items)}

Cerințe:
- Întoarce EXACT {n} obiecte în `concepts`, toate cu `wave: 1`.
- Folosește DOAR ID-uri din listele de mai sus pentru `broll` și `reaction_face`.
- Fiecare concept trebuie să aibă un unghi diferit (situații diverse, fără repetiții).
- `rationale`: 1 propoziție clară în română despre de ce ar prinde clipul pe TikTok.
"""

    try:
        payload = generate_structured(
            contents=prompt,
            response_schema=_GeminiConceptsPayload,
            system_instruction=SYSTEM_PROMPT,
            temperature=0.9,
        )
        sanitized = [
            sanitize_concept_draft(
                draft=c,
                allowed_formats=allowed_formats,
                valid_hooks=selected_hooks,
                broll_items=broll_items,
                song_context_terms=song_terms,
                wave=1,
            )
            for c in payload.concepts[:n]
        ]
        if len(sanitized) < n:
            missing = n - len(sanitized)
            sanitized.extend(
                _fallback_concepts(
                    project, missing, allowed_formats, selected_hooks, broll_items, song_terms, wave=1
                )
            )
        return sanitized
    except Exception as exc:
        logger.warning("Gemini /concepts failed, returning deterministic fallback: %s", exc)
        return _fallback_concepts(
            project, n, allowed_formats, selected_hooks, broll_items, song_terms, wave=1
        )
