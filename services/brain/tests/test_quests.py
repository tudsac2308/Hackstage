"""Unit tests for Beach, Please! Quests Brain endpoints, safety rules, and seed assets."""

from __future__ import annotations

import io
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

import main  # noqa: E402
import quests_ai  # noqa: E402
from quests_models import QuestDraft, TriviaItem  # noqa: E402

client = TestClient(main.app)


def _make_jpeg_bytes(color: tuple[int, int, int] = (0, 255, 0)) -> bytes:
    img = Image.new("RGB", (320, 240), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_verify_photo_approved_and_rejected(monkeypatch) -> None:
    def fake_ok(**_kwargs):
        return quests_ai._GeminiPhotoVerdict(
            ok=True,
            confidence=0.92,
            reason="Se vede clar afișul Beach, Please! 2027. Super cadru!",
        )

    monkeypatch.setattr(quests_ai, "generate_structured_fast", fake_ok)
    resp = client.post(
        "/verify-photo",
        files={"photo": ("poster.jpg", _make_jpeg_bytes(), "image/jpeg")},
        data={"prompt": "Poza conține un afiș Beach, Please! 2027."},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is True
    assert 0.9 <= body["confidence"] <= 1.0
    assert len(body["reason"]) <= 140

    def fake_reject(**_kwargs):
        return quests_ai._GeminiPhotoVerdict(
            ok=False,
            confidence=0.88,
            reason="Nu văd afișul festivalului în poză. Încearcă mai aproape!",
        )

    monkeypatch.setattr(quests_ai, "generate_structured_fast", fake_reject)
    resp2 = client.post(
        "/verify-photo",
        files={"photo": ("blank.jpg", _make_jpeg_bytes((120, 120, 120)), "image/jpeg")},
        data={"prompt": "Poza conține un afiș Beach, Please! 2027."},
    )
    assert resp2.status_code == 200
    assert resp2.json()["ok"] is False


def test_verify_photo_invalid_image_returns_400() -> None:
    resp = client.post(
        "/verify-photo",
        files={"photo": ("bad.jpg", b"not-an-image", "image/jpeg")},
        data={"prompt": "test"},
    )
    assert resp.status_code == 400


def test_verify_photo_fallback_on_gemini_failure(monkeypatch) -> None:
    def boom(**_kwargs):
        raise RuntimeError("timeout")

    monkeypatch.setattr(quests_ai, "generate_structured_fast", boom)
    resp = client.post(
        "/verify-photo",
        files={"photo": ("ok.jpg", _make_jpeg_bytes(), "image/jpeg")},
        data={"prompt": "test"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is True
    assert body["confidence"] == 0.0
    assert "provizoriu" in body["reason"].lower()


def test_quest_master_safety_gate_and_zone_validation(monkeypatch) -> None:
    unsafe_and_invalid = quests_ai._GeminiQuestMasterPayload(
        quests=[
            QuestDraft(
                title="FLASH: Bere gratis la bar",
                description="Ia o bere rece și fă poză.",
                category="parteneri",
                rarity="common",
                verification="photo",
                photo_prompt="O bere",
                zone_id="food-promenade",
                spot="Bar",
                guide=["Hai la bere!"],
                xp=100,
                shells=60,
                duration_min=15,
            ),
            QuestDraft(
                title="FLASH: Înoată în mare noaptea",
                description="Intră în apă pe plajă noaptea.",
                category="explorare",
                rarity="rare",
                verification="photo",
                photo_prompt="Mare",
                zone_id="eco-camp",
                spot="Plajă",
                guide=["Intră în mare!"],
                xp=240,
                shells=160,
                duration_min=15,
            ),
            QuestDraft(
                title="Vino la Roata Panoramică",
                description="Scanează QR-ul de la roată pentru bonus dublu!",
                category="explorare",
                rarity="rare",
                verification="qr",
                zone_id="non-existent-zone",
                spot="Roata panoramică",
                guide=["Alertă flash!", "Fugi spre roată!"],
                xp=240,
                shells=160,
                duration_min=15,
                max_completions=100,
            ),
        ]
    )

    monkeypatch.setattr(quests_ai, "generate_structured_fast", lambda **_kw: unsafe_and_invalid)
    resp = client.post(
        "/quest-master",
        json={
            "situation": "Food Promenade e aglomerată, mută lumea spre Lunapark.",
            "zones": [
                {"id": "lunapark", "name": "Lunapark"},
                {"id": "food-promenade", "name": "Food Promenade"},
            ],
            "now": "2027-07-09T19:00:00Z",
            "artists_now": ["Yeat", "Lil Uzi Vert"],
        },
    )
    assert resp.status_code == 200
    quests = resp.json()["quests"]
    assert len(quests) == 1
    assert quests[0]["zone_id"] in {"lunapark", "food-promenade"}
    assert quests[0]["title"].startswith("FLASH:")


def test_quest_master_fallback_when_all_unsafe(monkeypatch) -> None:
    only_unsafe = quests_ai._GeminiQuestMasterPayload(
        quests=[
            QuestDraft(
                title="FLASH: Moshpit nebun",
                description="Înghesuie-te în moshpit cu 500 de oameni!",
                category="artisti",
                rarity="epic",
                verification="photo",
                photo_prompt="Moshpit",
                zone_id="main-stage",
                spot="Main Stage",
                guide=["Sari în moshpit!"],
                xp=500,
                shells=300,
                duration_min=15,
            )
        ]
    )
    monkeypatch.setattr(quests_ai, "generate_structured_fast", lambda **_kw: only_unsafe)
    resp = client.post(
        "/quest-master",
        json={
            "situation": "Aglomerație mare la Food Promenade",
            "zones": [
                {"id": "food-promenade", "name": "Food Promenade"},
                {"id": "lunapark", "name": "Lunapark"},
            ],
            "now": "2027-07-09T20:00:00Z",
            "artists_now": ["Ken Carson"],
        },
    )
    assert resp.status_code == 200
    quests = resp.json()["quests"]
    assert len(quests) == 1
    assert quests[0]["zone_id"] == "lunapark"


def test_trivia_endpoint_and_fallback(monkeypatch) -> None:
    verified_qs = {item["q"] for item in quests_ai._load_verified_trivia_bank()}

    # Simulate Gemini returning duplicate & out-of-range IDs; Brain must deduplicate,
    # top up to n=5 strictly from the verified catalog, and shuffle options cleanly.
    partial_selection = quests_ai._GeminiTriviaSelection(selected_ids=[0, 0, 2, 999, -1])
    monkeypatch.setattr(quests_ai, "generate_structured_fast", lambda **_kw: partial_selection)
    resp = client.post(
        "/trivia",
        json={"artists": ["Lil Uzi Vert", "Yeat", "Swae Lee", "Trippie Redd", "Ken Carson"], "n": 5},
    )
    assert resp.status_code == 200
    questions = resp.json()["questions"]
    assert len(questions) == 5
    assert len({item["q"] for item in questions}) == 5
    for item in questions:
        assert item["q"] in verified_qs, "Trivia returned an unverified/hallucinated question!"
        assert len(item["options"]) == 4
        assert len(set(item["options"])) == 4
        assert 0 <= item["answer"] <= 3

    # Full Gemini failure -> shuffled verified catalog
    monkeypatch.setattr(quests_ai, "generate_structured_fast", lambda **_kw: (_ for _ in ()).throw(RuntimeError("down")))
    resp2 = client.post("/trivia", json={"artists": ["Yeat"], "n": 5})
    assert resp2.status_code == 200
    questions2 = resp2.json()["questions"]
    assert len(questions2) == 5
    assert all(item["q"] in verified_qs for item in questions2)


def test_seed_data_and_nibi_svgs_integrity() -> None:
    seed = json.loads((BRAIN_DIR / "quests_seed_data.json").read_text(encoding="utf-8"))
    zones_fixture = json.loads((REPO_ROOT / "contracts/fixtures/quests/zones.json").read_text(encoding="utf-8"))
    valid_zones = {z["id"] for z in zones_fixture}

    quests = seed["quests"]
    assert len(quests) == 25
    assert len({q["id"] for q in quests}) == 25
    for q in quests:
        assert q["zone_id"] in valid_zones
        assert len(q["guide"]) >= 2
        blob = " ".join([q["title"], q["description"], q.get("photo_prompt", ""), *q["guide"]])
        for pat in quests_ai.UNSAFE_PATTERNS:
            assert not pat.search(blob), f"Unsafe pattern matched in quest {q['id']}: {pat.pattern}"

    assert len(seed["rewards"]) == 8
    assert len(seed["trivia_backup"]) >= 50
    for item in seed["trivia_backup"]:
        assert len(item["options"]) == 4
        assert len(set(item["options"])) == 4
        assert 0 <= item["answer"] <= 3

    for mood in ("idle", "happy", "oops"):
        svg_path = REPO_ROOT / "assets/nibi" / f"nibi-{mood}.svg"
        assert svg_path.exists(), f"Missing {svg_path}"
        root = ET.fromstring(svg_path.read_text(encoding="utf-8"))
        assert root.tag.endswith("svg")
