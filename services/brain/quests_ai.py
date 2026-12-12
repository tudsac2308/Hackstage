"""AI logic for Beach, Please! Quests: /verify-photo, /quest-master, /trivia."""

from __future__ import annotations

import io
import json
import logging
import random
import re
from pathlib import Path

from google.genai import types
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

from config import BRAIN_DIR
from gemini_client import generate_structured_fast
from quests_models import (
    QuestCategory,
    QuestDraft,
    QuestMasterRequest,
    QuestMasterResponse,
    QuestRarity,
    TriviaItem,
    TriviaRequest,
    TriviaResponse,
    VerifyPhotoResponse,
    ZoneRef,
)

logger = logging.getLogger(__name__)

SEED_DATA_PATH: Path = BRAIN_DIR / "quests_seed_data.json"

RARITY_REWARDS: dict[QuestRarity, tuple[int, int]] = {
    "common": (50, 30),
    "rare": (120, 80),
    "epic": (250, 150),
    "legendary": (500, 300),
}

# Strict safety blocklist per QUESTS_CONTRACTS.md §3 (no alcohol, water/sea, night beach, crowding)
UNSAFE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(alcool|bere|shot|shoturi|cocktail|pahar de vin|vin roșu|vin alb|prosecco|șampanie|"
        r"vodka|whisky|tequila|gin|băutură alcoolică|beție|îmbătat|ebrietate)\b",
        re.I,
    ),
    re.compile(r"\b(înot|înoată|în mare|în apă|intră în apă|scaldă|valuri noaptea|plajă noaptea|pe plajă noaptea)\b", re.I),
    re.compile(r"\b(înghesuie|înghesuială|împinge|moshpit|wall of death|sari gard|escaladează|aleargă în mulțime)\b", re.I),
    re.compile(r"\b(drog|substanțe|fumat|țigară|vape)\b", re.I),
)

DEFAULT_ZONES: list[ZoneRef] = [
    ZoneRef(id="main-stage", name="Main Stage"),
    ZoneRef(id="golden-circle", name="Golden Circle"),
    ZoneRef(id="lunapark", name="Lunapark"),
    ZoneRef(id="food-promenade", name="Food Promenade"),
    ZoneRef(id="sport-arena", name="Sport Arena"),
    ZoneRef(id="sponsor-village", name="Sponsor Village"),
    ZoneRef(id="muzeul-planetelor", name="Muzeul Planetelor"),
    ZoneRef(id="eco-camp", name="Eco Camp"),
]

# Offline Romanian trivia backup bank (Beach, Please! 2027, NIBIRU, line-up & festival facts)
FALLBACK_TRIVIA_BANK: list[dict] = [
    {
        "q": "În ce stațiune are loc Beach, Please!?",
        "options": ["Mamaia", "Costinești", "Vama Veche", "Eforie Nord"],
        "answer": 1,
    },
    {
        "q": "Cum se numește resortul în care se desfășoară festivalul?",
        "options": ["NIBIRU", "Neptun", "Saturn", "Olimp"],
        "answer": 0,
    },
    {
        "q": "Cine dintre acești artiști este confirmat în line-up-ul Beach, Please! 2027?",
        "options": ["Eminem", "Lil Uzi Vert", "Ed Sheeran", "Coldplay"],
        "answer": 1,
    },
    {
        "q": "Ce artist din colectivul Opium este în line-up-ul Beach, Please! 2027?",
        "options": ["Ken Carson", "Post Malone", "Bad Bunny", "The Weeknd"],
        "answer": 0,
    },
    {
        "q": "Care este numele celebrului hit al lui Lil Uzi Vert lansat în 2017?",
        "options": ["XO Tour Llif3", "Sicko Mode", "God's Plan", "Sunflower"],
        "answer": 0,
    },
    {
        "q": "Cu cine a colaborat Swae Lee la piesa „Sunflower” din Spider-Verse?",
        "options": ["Drake", "Post Malone", "Future", "Travis Scott"],
        "answer": 1,
    },
    {
        "q": "Ce album al lui Yeat a debutat pe locul 2 în Billboard 200 în 2024?",
        "options": ["2093", "Astroworld", "Whole Lotta Red", "Utopia"],
        "answer": 0,
    },
    {
        "q": "Din ce duo hip-hop celebru face parte Swae Lee?",
        "options": ["Migos", "Rae Sremmurd", "OutKast", "Run The Jewels"],
        "answer": 1,
    },
    {
        "q": "Ce piesă celebră a lui Trippie Redd cu Playboi Carti a devenit virală pe TikTok?",
        "options": ["Miss The Rage", "Goosebumps", "Lucid Dreams", "Magnolia"],
        "answer": 0,
    },
    {
        "q": "Câte zile durează festivalul Beach, Please!?",
        "options": ["2 zile", "3 zile", "5 zile", "7 zile"],
        "answer": 2,
    },
    {
        "q": "Care este culoarea neon emblematică a brandingului Beach, Please!?",
        "options": ["Verde neon", "Portocaliu pastel", "Maro", "Galben pal"],
        "answer": 0,
    },
    {
        "q": "Ce atracție iconică din Lunapark oferă priveliște asupra întregului NIBIRU?",
        "options": ["Roata panoramică", "Piscina olimpică", "Pârtia de schi", "Submarinul"],
        "answer": 0,
    },
    {
        "q": "Care este moneda din Beach, Please! Quests pe care o cheltuiești în Shop?",
        "options": ["Scoici", "Bilete de tren", "Diamante roz", "Fise de bowling"],
        "answer": 0,
    },
    {
        "q": "Cum se numește extraterestrul-ghid din Beach, Please! Quests?",
        "options": ["Nibi", "Zorg", "Bubu", "Rex"],
        "answer": 0,
    },
    {
        "q": "Ce raritate oferă cel mai mare bonus de XP (500 XP) la un quest?",
        "options": ["Common", "Rare", "Epic", "Legendary"],
        "answer": 3,
    },
    {
        "q": "Ce zonă din NIBIRU găzduiește cele 30+ restaurante de pe plajă?",
        "options": ["Food Promenade", "Eco Camp", "Sport Arena", "Muzeul Planetelor"],
        "answer": 0,
    },
    {
        "q": "Care dintre următorii artiști este cunoscut pentru albumul „A Great Chaos”?",
        "options": ["Ken Carson", "Swae Lee", "Trippie Redd", "Lil Uzi Vert"],
        "answer": 0,
    },
    {
        "q": "Ce sport cu rachetă poți juca la Sport Arena din NIBIRU?",
        "options": ["Padel", "Curling", "Polo pe apă", "Hochei pe gheață"],
        "answer": 0,
    },
    {
        "q": "Ce simbol celebru are Yeat asociat frecvent cu estetica lui muzicală?",
        "options": ["Clopotul (Bell)", "Chitara acustică", "Acordeonul", "Pianul clasic"],
        "answer": 0,
    },
    {
        "q": "Pe ce album al lui Lil Uzi Vert se află hitul „Just Wanna Rock”?",
        "options": ["Pink Tape", "Graduation", "Certified Lover Boy", "Rodeo"],
        "answer": 0,
    },
]


# --- 1. POST /verify-photo ---


class _GeminiPhotoVerdict(BaseModel):
    ok: bool = Field(description="True if the photo reasonably satisfies the prompt requirements")
    confidence: float = Field(ge=0.0, le=1.0, description="Confidence score 0..1")
    reason: str = Field(description="Short, friendly Romanian explanation (max 120 chars) from Nibi")


def _compress_photo_for_vision(raw_bytes: bytes, max_side: int = 640) -> tuple[bytes, str]:
    """Fast EXIF-safe downscale to <=640px JPEG so even 10MB phone photos finish well under 8s."""
    img = Image.open(io.BytesIO(raw_bytes))
    try:
        img.draft("RGB", (max_side * 2, max_side * 2))
    except Exception:
        pass
    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((max_side, max_side), Image.Resampling.BILINEAR)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=72, optimize=False)
    return buf.getvalue(), "image/jpeg"


def verify_photo(photo_bytes: bytes, prompt: str) -> VerifyPhotoResponse:
    """Verify a player's uploaded photo against quest.photo_prompt using Gemini Vision."""
    if not photo_bytes:
        raise ValueError("Poza lipsește sau este goală.")
    clean_prompt = (prompt or "").strip() or "Poza arată un moment real de la festival."

    try:
        jpeg_bytes, mime_type = _compress_photo_for_vision(photo_bytes)
    except Exception as exc:
        raise ValueError(f"Fișier imagine invalid: {exc}") from exc

    system_instruction = (
        "Ești Nibi, ghidul AI al jocului Beach, Please! Quests. Verifici pozele trimise de jucători ca dovadă pentru un quest. "
        "Fii corect dar rezonabil (acceptă și poze de test pe ecran/afiș imprimat în demo, dar RESPINGE clar poze fără legătură, negre sau complet greșite). "
        "Scrie câmpul `reason` în română naturală, prietenoasă, MAXIM 120 caractere."
    )
    vision_prompt = (
        f"Cerința quest-ului: \"{clean_prompt}\"\n\n"
        "Îndeplinește poza atașată această cerință?\n"
        "- Dacă DA: `ok: true`, `confidence` între 0.65 și 0.99, `reason` scurt în română cu ce ai văzut în poză.\n"
        "- Dacă NU: `ok: false`, `confidence` între 0.60 și 0.99, `reason` scurt în română care explică clar ce lipsește."
    )

    try:
        img_part = types.Part.from_bytes(data=jpeg_bytes, mime_type=mime_type)
        verdict = generate_structured_fast(
            contents=[img_part, vision_prompt],
            response_schema=_GeminiPhotoVerdict,
            system_instruction=system_instruction,
            temperature=0.1,
        )
        reason = verdict.reason.strip()[:140] or (
            "Super poză! Dovada a fost validată." if verdict.ok else "Nu se vede clar elementul cerut. Mai încearcă!"
        )
        return VerifyPhotoResponse(
            ok=verdict.ok,
            confidence=round(float(verdict.confidence), 3),
            reason=reason,
        )
    except Exception as exc:
        logger.warning("Gemini /verify-photo failed (%s), returning provisional approval fallback", exc)
        return VerifyPhotoResponse(
            ok=True,
            confidence=0.0,
            reason="Verificare AI indisponibilă, aprobat provizoriu.",
        )


# --- 2. POST /quest-master ---


class _GeminiQuestMasterPayload(BaseModel):
    quests: list[QuestDraft] = Field(default_factory=list)


def _is_safe_quest(draft: QuestDraft) -> bool:
    blob = " ".join(
        [
            draft.title,
            draft.description,
            draft.spot,
            draft.photo_prompt or "",
            *draft.guide,
        ]
    )
    return not any(pat.search(blob) for pat in UNSAFE_PATTERNS)


def _sanitize_quest_draft(draft: QuestDraft, zones: list[ZoneRef]) -> QuestDraft:
    zone_ids = [z.id for z in zones]
    zone_by_id = {z.id: z for z in zones}
    zone_id = draft.zone_id if draft.zone_id in zone_by_id else zone_ids[0]

    base_xp, base_shells = RARITY_REWARDS.get(draft.rarity, (120, 80))
    # Flash quests may grant up to 2x bonus, clamp sensibly
    xp = draft.xp if (base_xp <= draft.xp <= base_xp * 2) else base_xp * 2
    shells = draft.shells if (base_shells <= draft.shells <= base_shells * 2) else base_shells * 2

    guide = [line.strip()[:160] for line in draft.guide if line.strip()][:4]
    if len(guide) < 2:
        guide = [
            f"Alertă flash de la Nibi! Ai {draft.duration_min} minute.",
            f"Fugi spre {zone_by_id[zone_id].name} și ia-ți bonusul!",
        ]

    photo_prompt = draft.photo_prompt.strip() if draft.photo_prompt else None
    if draft.verification == "photo" and not photo_prompt:
        photo_prompt = f"Poza arată clar zona {draft.spot or zone_by_id[zone_id].name} din festival."
    if draft.verification != "photo":
        photo_prompt = None

    title = draft.title.strip()
    if not title.upper().startswith("FLASH"):
        title = f"FLASH: {title}"

    return QuestDraft(
        title=title[:80],
        description=draft.description.strip()[:220],
        category=draft.category,
        rarity=draft.rarity,
        verification=draft.verification,
        photo_prompt=photo_prompt,
        zone_id=zone_id,
        spot=(draft.spot or zone_by_id[zone_id].name).strip()[:60],
        guide=guide,
        xp=min(1000, max(50, xp)),
        shells=min(600, max(30, shells)),
        duration_min=max(5, min(60, draft.duration_min)),
        max_completions=draft.max_completions or 100,
    )


def _fallback_quest_master(req: QuestMasterRequest, zones: list[ZoneRef]) -> QuestMasterResponse:
    """Safe deterministic crowd-steering flash quest fallback."""
    sit_lower = req.situation.lower()
    # Pick a destination zone mentioned or avoid the crowded zone mentioned
    target_zone = zones[0]
    for z in zones:
        if z.name.lower() in sit_lower or z.id.lower() in sit_lower:
            # Prefer a DIFFERENT zone if the mentioned one sounds crowded
            if any(w in sit_lower for w in ("aglomer", "coadă", "coada", "plin", "mută", "muta")):
                continue
            target_zone = z
            break
    else:
        for z in zones:
            if z.id in ("lunapark", "sport-arena", "muzeul-planetelor", "eco-camp"):
                target_zone = z
                break

    fallback_quest = QuestDraft(
        title=f"FLASH: Bonus dublu în {target_zone.name}",
        description=f"Ai 15 minute să ajungi în {target_zone.name}. Primii 100 de jucători primesc XP și scoici duble!",
        category="explorare",
        rarity="rare",
        verification="photo",
        photo_prompt=f"Poza arată un reper vizibil din zona {target_zone.name} (festival, lumini, atracții).",
        zone_id=target_zone.id,
        spot=target_zone.name,
        guide=[
            "Alertă flash de la Nibi! E momentul să te miști.",
            f"Lasă aglomerația și vino în {target_zone.name} în următoarele 15 minute.",
            "Primii 100 iau 240 XP și 160 scoici!",
        ],
        xp=240,
        shells=160,
        duration_min=15,
        max_completions=100,
    )
    return QuestMasterResponse(quests=[fallback_quest])


def run_quest_master(req: QuestMasterRequest) -> QuestMasterResponse:
    """Generate 1-3 safe flash quest proposals based on live festival crowd/event situation."""
    zones = req.zones or DEFAULT_ZONES
    zones_text = "\n".join(f"- `{z.id}`: {z.name}" for z in zones)
    artists_str = ", ".join(req.artists_now) if req.artists_now else "artiștii din line-up"

    system_instruction = (
        "Ești Quest Master AI pentru Beach, Please! 2027 (resortul NIBIRU, Costinești). "
        "Ajuți organizatorii să dirijeze fluxul mulțimii (155.000 oameni) prin quests flash distractive și sigure.\n"
        "REGULI DE SIGURANȚĂ ABSOLUTE (ZERO EXCEPȚII):\n"
        "- INTERZIS orice quest legat de alcool, băuturi alcoolice, baruri sau fumat.\n"
        "- INTERZIS orice quest în apă, în mare sau pe plajă noaptea.\n"
        "- INTERZIS orice quest care provoacă aglomerare periculoasă, alergare în mulțime sau moshpit.\n"
        "- Folosește EXCLUSIV `zone_id` din lista dată.\n"
        "- Scrie toate textele și replicile ghidului Nibi (`guide`: 2-3 replici energice) în română naturală."
    )
    prompt = f"""Situație raportată de organizator: "{req.situation}"
Ora curentă: {req.now or "seara la festival"}
Artiști pe scenă acum / curând: {artists_str}

Zone disponibile (folosește DOAR aceste `zone_id`):
{zones_text}

Propune 2 quests flash distincte (`quests`: 2 elemente) care rezolvă concret situația organizatorului (de ex. mută oamenii din zona aglomerată spre zone libere/atracții/hidratare):
- `verification`: alege între `"photo"` (cu `photo_prompt` clar), `"qr"` sau `"code"`.
- `rarity`: `"common"` (xp ~100, shells ~60), `"rare"` (xp ~240, shells ~160) sau `"epic"` (xp ~350, shells ~200).
- `duration_min`: 10-20 minute.
- `max_completions`: 50-150 (ca să creeze urgență fără aglomerare).
- `guide`: 2-3 replici scurte și amuzante ale lui Nibi (extraterestrul ghid).
"""

    try:
        payload = generate_structured_fast(
            contents=prompt,
            response_schema=_GeminiQuestMasterPayload,
            system_instruction=system_instruction,
            temperature=0.6,
        )
        safe_quests = [
            _sanitize_quest_draft(q, zones)
            for q in payload.quests[:3]
            if _is_safe_quest(q)
        ]
        if not safe_quests:
            logger.warning("All Quest Master proposals filtered by safety gate; using safe fallback")
            return _fallback_quest_master(req, zones)
        return QuestMasterResponse(quests=safe_quests)
    except Exception as exc:
        logger.warning("Gemini /quest-master failed (%s); returning safe fallback", exc)
        return _fallback_quest_master(req, zones)


# --- 3. POST /trivia ---


class _GeminiTriviaSelection(BaseModel):
    selected_ids: list[int] = Field(
        default_factory=list,
        description="Distinct numeric IDs chosen from the provided verified trivia list",
    )


def _load_verified_trivia_bank() -> list[dict]:
    """Load the hand-verified Romanian trivia catalog (zero hallucinations)."""
    items: list[dict] = []
    seen: set[str] = set()
    if SEED_DATA_PATH.exists():
        try:
            seed = json.loads(SEED_DATA_PATH.read_text(encoding="utf-8"))
            for q in seed.get("trivia_backup", []):
                q_text = (q.get("q") or "").strip()
                opts = q.get("options") or []
                ans = q.get("answer")
                if q_text and len(opts) == 4 and isinstance(ans, int) and 0 <= ans <= 3:
                    key = q_text.lower()
                    if key not in seen:
                        seen.add(key)
                        items.append(
                            {
                                "topic": str(q.get("topic") or "festival"),
                                "q": q_text,
                                "options": [str(o).strip() for o in opts],
                                "answer": ans,
                            }
                        )
        except Exception as exc:
            logger.warning("Failed to load trivia_backup from seed JSON: %s", exc)

    if not items:
        for q in FALLBACK_TRIVIA_BANK:
            key = q["q"].lower().strip()
            if key not in seen:
                seen.add(key)
                items.append({"topic": "festival", **q})
    return items


def _shuffle_options(entry: dict) -> TriviaItem:
    """Randomize the 4 answer choices while preserving the exact correct answer index."""
    opts = list(entry["options"])
    correct_value = opts[entry["answer"]]
    random.shuffle(opts)
    return TriviaItem(
        q=entry["q"],
        options=opts,
        answer=opts.index(correct_value),
    )


def _select_candidate_pool(bank: list[dict], artists: list[str], n: int) -> list[dict]:
    """Build a balanced, shuffled candidate shortlist matching requested artists + festival."""
    wanted = {a.lower().strip() for a in artists if a.strip()}
    artist_items = [it for it in bank if it.get("topic", "").lower() in wanted]
    festival_items = [it for it in bank if it.get("topic", "").lower() == "festival"]
    other_items = [it for it in bank if it not in artist_items and it not in festival_items]

    random.shuffle(artist_items)
    random.shuffle(festival_items)
    random.shuffle(other_items)

    target_pool = max(16, n * 3)
    fest_quota = min(len(festival_items), max(3, target_pool // 3))
    artist_quota = min(len(artist_items), target_pool - fest_quota)

    pool = artist_items[:artist_quota] + festival_items[:fest_quota]
    if len(pool) < target_pool:
        remainder = artist_items[artist_quota:] + festival_items[fest_quota:] + other_items
        pool.extend(remainder[: target_pool - len(pool)])

    random.shuffle(pool)
    return pool


def _fallback_trivia(n: int, pool: list[dict] | None = None, exclude_qs: set[str] | None = None) -> list[TriviaItem]:
    exclude = {q.lower().strip() for q in (exclude_qs or set())}
    source = list(pool) if pool is not None else _load_verified_trivia_bank()
    random.shuffle(source)
    picked: list[TriviaItem] = []
    for item in source:
        if item["q"].lower().strip() in exclude:
            continue
        picked.append(_shuffle_options(item))
        if len(picked) >= n:
            break
    return picked


def generate_trivia(req: TriviaRequest) -> TriviaResponse:
    """Select and shuffle n 100%-verified Romanian trivia questions using Gemini as curator.

    Uses a hand-verified fact bank so Gemini can NEVER hallucinate fake albums or artists,
    while still curating a balanced, fun progression tailored to req.artists.
    """
    artists = [a.strip() for a in req.artists if a.strip()] or [
        "Lil Uzi Vert",
        "Yeat",
        "Swae Lee",
        "Trippie Redd",
        "Ken Carson",
    ]
    bank = _load_verified_trivia_bank()
    candidates = _select_candidate_pool(bank, artists, req.n)
    catalog_lines = "\n".join(
        f"[{idx}] ({it['topic']}) {it['q']}" for idx, it in enumerate(candidates)
    )

    system_instruction = (
        "Ești curator de dueluri trivia pentru Beach, Please! Quests (Costinești, NIBIRU, 2027). "
        "NU inventa întrebări noi. Alege EXCLUSIV ID-uri numerice din lista verificată primită, "
        "combinând 1-2 întrebări despre festival cu întrebări variate despre artiștii ceruți (fără să repeți același artist consecutiv)."
    )
    prompt = (
        f"Artiști ceruți pentru duel: {', '.join(artists[:8])}\n"
        f"Alege EXACT {req.n} ID-uri distincte din lista de mai jos (de la ușor spre greu):\n\n"
        f"{catalog_lines}"
    )

    try:
        selection = generate_structured_fast(
            contents=prompt,
            response_schema=_GeminiTriviaSelection,
            system_instruction=system_instruction,
            temperature=0.5,
        )
        chosen: list[TriviaItem] = []
        seen_ids: set[int] = set()
        seen_qs: set[str] = set()

        for idx in selection.selected_ids:
            if idx in seen_ids or not (0 <= idx < len(candidates)):
                continue
            entry = candidates[idx]
            seen_ids.add(idx)
            seen_qs.add(entry["q"].lower().strip())
            chosen.append(_shuffle_options(entry))
            if len(chosen) >= req.n:
                break

        if len(chosen) < req.n:
            chosen.extend(_fallback_trivia(req.n - len(chosen), pool=candidates, exclude_qs=seen_qs))
        return TriviaResponse(questions=chosen[: req.n])
    except Exception as exc:
        logger.warning("Gemini /trivia curation failed (%s); returning shuffled verified bank", exc)
        return TriviaResponse(questions=_fallback_trivia(req.n, pool=candidates))
