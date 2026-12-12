"""Live Gemini smoke & latency benchmark for Beach, Please! Quests (< 8s API SLA)."""

from __future__ import annotations

import io
import json
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw

BRAIN_DIR = Path(__file__).resolve().parent.parent
if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from quests_ai import generate_trivia, run_quest_master, verify_photo  # noqa: E402
from quests_models import QuestMasterRequest, TriviaRequest, ZoneRef  # noqa: E402


def _make_mock_poster() -> bytes:
    img = Image.new("RGB", (720, 960), color=(5, 7, 10))
    draw = ImageDraw.Draw(img)
    draw.rectangle([30, 30, 690, 930], outline=(0, 255, 0), width=10)
    draw.rectangle([60, 120, 660, 280], fill=(0, 255, 0))
    draw.text((120, 175), "BEACH, PLEASE! 2027", fill=(5, 7, 10))
    draw.text((140, 360), "NIBIRU - COSTINESTI", fill=(0, 255, 0))
    draw.text((140, 440), "LIL UZI VERT  |  YEAT", fill=(255, 255, 255))
    draw.text((140, 500), "SWAE LEE  |  KEN CARSON", fill=(255, 255, 255))
    draw.text((140, 560), "TRIPPIE REDD", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def _make_blank_image() -> bytes:
    img = Image.new("RGB", (400, 400), color=(90, 90, 95))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=80)
    return buf.getvalue()


def main() -> None:
    print("=== 1. POST /verify-photo (matching Beach, Please! 2027 poster) ===")
    t0 = time.perf_counter()
    res_ok = verify_photo(
        _make_mock_poster(),
        "Poza conține un afiș sau un banner Beach, Please! (logo, line-up sau numele festivalului).",
    )
    dt1 = time.perf_counter() - t0
    print(f"Latency: {dt1:.2f}s | {res_ok.model_dump_json()}")

    print("\n=== 2. POST /verify-photo (blank gray square -> expect ok=false) ===")
    t0 = time.perf_counter()
    res_no = verify_photo(
        _make_blank_image(),
        "Poza conține un afiș sau un banner Beach, Please! (logo, line-up sau numele festivalului).",
    )
    dt2 = time.perf_counter() - t0
    print(f"Latency: {dt2:.2f}s | {res_no.model_dump_json()}")

    print("\n=== 3. POST /quest-master (crowd steering Food Promenade -> Lunapark) ===")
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
    dt3 = time.perf_counter() - t0
    print(f"Latency: {dt3:.2f}s | quests={len(qm.quests)}")
    print(json.dumps(qm.model_dump(exclude_none=True), ensure_ascii=False, indent=2))

    print("\n=== 4. POST /trivia (n=5, 2027 line-up) ===")
    t0 = time.perf_counter()
    tr = generate_trivia(
        TriviaRequest(
            artists=["Lil Uzi Vert", "Yeat", "Swae Lee", "Trippie Redd", "Ken Carson"],
            n=5,
        )
    )
    dt4 = time.perf_counter() - t0
    print(f"Latency: {dt4:.2f}s | questions={len(tr.questions)}")
    print(json.dumps(tr.model_dump(), ensure_ascii=False, indent=2))

    print("\n=== SUMMARY ===")
    print(f"verify-photo(match)={dt1:.2f}s ok={res_ok.ok} | verify-photo(blank)={dt2:.2f}s ok={res_no.ok}")
    print(f"quest-master={dt3:.2f}s | trivia={dt4:.2f}s")


if __name__ == "__main__":
    main()
