"""Live Gemini smoke & real-photo latency benchmark for Beach, Please! Quests (< 8s API SLA)."""

from __future__ import annotations

import io
import json
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from quests_ai import _load_verified_trivia_bank, generate_trivia, run_quest_master, verify_photo  # noqa: E402
from quests_models import QuestMasterRequest, TriviaRequest, ZoneRef  # noqa: E402


def _make_mock_poster() -> bytes:
    img = Image.new("RGB", (1440, 1920), color=(5, 7, 10))
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, 40, 1400, 1880], outline=(0, 255, 0), width=16)
    draw.rectangle([100, 220, 1340, 520], fill=(0, 255, 0))
    draw.text((280, 340), "BEACH, PLEASE! 2027", fill=(5, 7, 10))
    draw.text((320, 720), "NIBIRU - COSTINESTI", fill=(0, 255, 0))
    draw.text((320, 880), "LIL UZI VERT  |  YEAT  |  SWAE LEE", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    return buf.getvalue()


def _load_real_or_fallback(rel_path: str) -> bytes | None:
    p = REPO_ROOT / rel_path
    return p.read_bytes() if p.exists() else None


def main() -> None:
    failures: list[str] = []

    photo_cases: list[tuple[str, bytes, str, bool]] = [
        (
            "Poster Beach, Please! 2027 (match)",
            _make_mock_poster(),
            "Poza conține un afiș sau un banner Beach, Please! (logo, line-up sau numele festivalului).",
            True,
        ),
    ]

    sunset_bytes = _load_real_or_fallback("apps/web/src/assets/images/broll_sunset_sea_1797073078922.jpg")
    if sunset_bytes:
        photo_cases.append(
            (
                "Real photo sunset_sea (694KB) vs sunset prompt (match)",
                sunset_bytes,
                "Poza arată un apus de soare sau cer de seară la mare / pe plajă.",
                True,
            )
        )
        photo_cases.append(
            (
                "Real photo sunset_sea (694KB) vs poster prompt (MISMATCH)",
                sunset_bytes,
                "Poza conține un afiș sau un banner Beach, Please! (logo, line-up sau numele festivalului).",
                False,
            )
        )

    city_bytes = _load_real_or_fallback("apps/web/src/assets/images/broll_city_neon_1797073080583.jpg")
    if city_bytes:
        photo_cases.append(
            (
                "Real photo city_neon (815KB) vs OPPO selfie prompt (MISMATCH)",
                city_bytes,
                "Selfie în care se vede un stand sau branding OPPO.",
                False,
            )
        )

    # Stress-test a huge 10 MB camera-sized JPEG if present locally
    nb3_dir = REPO_ROOT / "assets" / "nb3"
    big_photos = sorted(nb3_dir.glob("*.jpg")) if nb3_dir.exists() else []
    if big_photos:
        huge = big_photos[0].read_bytes()
        photo_cases.append(
            (
                f"Huge phone-scale JPEG ({len(huge)/1e6:.1f}MB) vs OPPO prompt (MISMATCH)",
                huge,
                "Selfie în care se vede un stand sau branding OPPO.",
                False,
            )
        )

    print("=== 1. POST /verify-photo (real photos & high-res stress test) ===")
    for label, raw, prompt, expected_ok in photo_cases:
        t0 = time.perf_counter()
        res = verify_photo(raw, prompt)
        dt = time.perf_counter() - t0
        status = "PASS" if (res.ok == expected_ok and dt < 8.0) else "FAIL"
        print(f"[{status}] {label}: {dt:.2f}s | expected={expected_ok} got={res.ok} conf={res.confidence} | {res.reason}")
        if status == "FAIL":
            failures.append(f"verify-photo {label}: expected={expected_ok} got={res.ok} dt={dt:.2f}s")

    print("\n=== 2. POST /quest-master (crowd steering Food Promenade -> Lunapark) ===")
    t0 = time.perf_counter()
    qm = run_quest_master(
        QuestMasterRequest(
            situation="Zona Food Promenade e aglomerată, trimite lumea spre roata panoramică și Sport Arena.",
            zones=[
                ZoneRef(id="main-stage", name="Main Stage"),
                ZoneRef(id="lunapark", name="Lunapark"),
                ZoneRef(id="food-promenade", name="Food Promenade"),
                ZoneRef(id="sport-arena", name="Sport Arena"),
                ZoneRef(id="muzeul-planetelor", name="Muzeul Planetelor"),
            ],
            now="2027-07-09T19:10:00Z",
            artists_now=["Yeat", "Lil Uzi Vert"],
        )
    )
    dt_qm = time.perf_counter() - t0
    print(f"Latency: {dt_qm:.2f}s | quests={len(qm.quests)}")
    for q in qm.quests:
        print(f"  - [{q.zone_id}] {q.title} ({q.rarity}, {q.verification}, {q.xp}XP/{q.shells}sh)")
    if dt_qm >= 8.0 or not qm.quests:
        failures.append(f"quest-master dt={dt_qm:.2f}s quests={len(qm.quests)}")

    print("\n=== 3. POST /trivia (n=5, zero-hallucination check) ===")
    verified_qs = {item["q"] for item in _load_verified_trivia_bank()}
    t0 = time.perf_counter()
    tr = generate_trivia(
        TriviaRequest(
            artists=["Lil Uzi Vert", "Yeat", "Swae Lee", "Trippie Redd", "Ken Carson"],
            n=5,
        )
    )
    dt_tr = time.perf_counter() - t0
    all_verified = all(item.q in verified_qs for item in tr.questions)
    print(f"Latency: {dt_tr:.2f}s | questions={len(tr.questions)} | all_verified={all_verified}")
    print(json.dumps(tr.model_dump(), ensure_ascii=False, indent=2))
    if dt_tr >= 8.0 or len(tr.questions) != 5 or not all_verified:
        failures.append(f"trivia dt={dt_tr:.2f}s len={len(tr.questions)} verified={all_verified}")

    print("\n=== FINAL VERDICT ===")
    if failures:
        print("FAILURES:", failures)
        sys.exit(1)
    print("ALL LIVE CHECKS PASSED (< 8s SLA, 0 hallucinations)!")


if __name__ == "__main__":
    main()
