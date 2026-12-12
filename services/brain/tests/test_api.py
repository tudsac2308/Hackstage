"""Automated tests for HookLab Brain API endpoints and core logic."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import patch

import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
FIXTURES_DIR = REPO_ROOT / "contracts" / "fixtures"

if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from main import app  # noqa: E402
from models import Concept, ConceptDraft, Clip, Project, SongAnalysis  # noqa: E402

client = TestClient(app)


def _create_synthetic_song(path: Path, duration: float = 36.0, sr: int = 22050) -> Path:
    """Synthesize a song with a loud, repeating melodic chorus at 10-20s and 24-34s."""
    t = np.linspace(0, duration, int(sr * duration), endpoint=False)
    signal = 0.08 * np.sin(2 * np.pi * 220.0 * t)

    # Add repeating high-energy chord progression ("chorus") at 10-20s and 24-34s
    for start_s in (10.0, 24.0):
        mask = (t >= start_s) & (t < start_s + 10.0)
        local_t = t[mask] - start_s
        # Simple 120 BPM beat pulses + 440Hz/554Hz/659Hz A-major chord
        beat = 0.5 + 0.5 * np.sin(2 * np.pi * 2.0 * local_t)
        chorus = (
            0.35 * np.sin(2 * np.pi * 440.0 * local_t)
            + 0.25 * np.sin(2 * np.pi * 554.37 * local_t)
            + 0.20 * np.sin(2 * np.pi * 659.25 * local_t)
        ) * beat
        signal[mask] += chorus

    signal = np.clip(signal, -0.95, 0.95).astype(np.float32)
    sf.write(str(path), signal, sr)
    return path


def test_health() -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


def test_broll_returns_valid_items() -> None:
    resp = client.get("/broll")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    for item in data:
        assert item["kind"] in ("broll", "reaction")
        assert isinstance(item["tags"], list)
        assert item["duration"] > 0


def test_analyze_librosa_fallback_on_synthetic_audio(tmp_path: Path) -> None:
    song_path = _create_synthetic_song(tmp_path / "test_song.wav")

    # Force librosa fallback (no external network call in unit test)
    with patch("analyzer._run_gemini_audio_analysis", side_effect=RuntimeError("offline test")):
        resp = client.post(
            "/analyze",
            json={"audio_path": str(song_path), "lyrics_text": "Linia 1\nLinia 2"},
        )

    assert resp.status_code == 200
    analysis = SongAnalysis.model_validate(resp.json())
    assert 35.0 <= analysis.duration <= 37.0
    assert analysis.bpm > 40.0
    assert len(analysis.waveform) == 200
    assert 0.0 <= min(analysis.waveform) <= max(analysis.waveform) <= 1.0
    assert 1 <= len(analysis.hooks) <= 3
    assert analysis.hooks[0].id == "h1"
    assert 7.0 <= (analysis.hooks[0].end - analysis.hooks[0].start) <= 15.0
    # Top hook should overlap one of the loud chorus regions (10-20s or 24-34s)
    h1 = analysis.hooks[0]
    overlaps_chorus = (h1.start <= 20.0 and h1.end >= 10.0) or (h1.start <= 34.0 and h1.end >= 24.0)
    assert overlaps_chorus, f"Expected hook to overlap chorus, got {h1}"


def test_analyze_missing_file_returns_404() -> None:
    resp = client.post("/analyze", json={"audio_path": "/nonexistent/missing.mp3"})
    assert resp.status_code == 404
    assert "error" in resp.json()


def test_concepts_sanitization_and_contract() -> None:
    project = json.loads((FIXTURES_DIR / "project.json").read_text(encoding="utf-8"))

    # Simulate Gemini returning an invalid broll ID and invalid reaction_face to test repair
    from concepts import _GeminiConceptsPayload

    mock_payload = _GeminiConceptsPayload(
        concepts=[
            ConceptDraft(
                wave=1,
                format="pov",
                hook_id="h1",
                overlay_text=["POV: e 3 dimineața și plouă pe geamul mașinii"],
                caption="melancolie totală 🌧️",
                hashtags=["#fyp", "#dor", "muzicaromaneasca"],
                broll=["nonexistent_broll_id"],
                style={"font": "tiktok", "text_position": "center", "theme": "dark"},
                rationale="POV nocturn foarte relatabil.",
            ),
            ConceptDraft(
                wave=1,
                format="reaction_split",
                hook_id="h2",
                overlay_text=["când intră drop-ul"],
                caption="wow 🤯",
                hashtags=["reaction"],
                broll=["city_night_01"],
                reaction_face="bad_reaction_id",
                style={"font": "tiktok", "text_position": "top", "theme": "dark"},
                rationale="Reacție expresivă pe drop.",
            ),
        ]
    )

    with patch("concepts.generate_structured", return_value=mock_payload):
        resp = client.post(
            "/concepts",
            json={"project": project, "n": 2, "formats": ["pov", "reaction_split"]},
        )

    assert resp.status_code == 200
    items = resp.json()
    assert len(items) == 2

    # Must NOT include id or project_id per CONTRACTS.md §3
    for item in items:
        assert "id" not in item
        assert "project_id" not in item

    # POV broll should be repaired to valid broll IDs (2 clips when available) from active index, hashtags stripped of '#'
    from broll import load_broll_index

    active_index = load_broll_index()
    valid_broll_ids = {item.id for item in active_index if item.kind == "broll"}
    valid_reaction_ids = {item.id for item in active_index if item.kind == "reaction"}

    expected_pov_min = min(3, max(1, len(valid_broll_ids)))
    assert expected_pov_min <= len(items[0]["broll"]) <= 4
    assert all(bid in valid_broll_ids for bid in items[0]["broll"])
    assert len(set(items[0]["broll"])) == len(items[0]["broll"])
    assert all(not tag.startswith("#") for tag in items[0]["hashtags"])

    # reaction_split must have empty broll and valid reaction_face when reaction clips exist
    assert items[1]["broll"] == []
    if valid_reaction_ids:
        assert items[1]["reaction_face"] in valid_reaction_ids
    else:
        assert items[1].get("reaction_face") is None


def test_next_wave_scoring_and_wave_increment() -> None:
    project = json.loads((FIXTURES_DIR / "project.json").read_text(encoding="utf-8"))
    concepts = json.loads((FIXTURES_DIR / "concepts.json").read_text(encoding="utf-8"))
    clips = json.loads((FIXTURES_DIR / "clips.json").read_text(encoding="utf-8"))

    # Use fallback path to verify deterministic scoring (c1 clearly beats c2)
    with patch("next_wave.generate_structured", side_effect=RuntimeError("offline test")):
        resp = client.post(
            "/next-wave",
            json={"project": project, "concepts": concepts, "clips": clips, "n": 3},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["insight"]["best_format"] == "pov"
    assert body["insight"]["best_hook_id"] == "h1"
    assert body["insight"]["winners"][0]["concept_id"] == "c1"
    assert len(body["concepts"]) == 3
    for c in body["concepts"]:
        assert c["wave"] == 2
        assert c["project_id"] == project["id"]
        assert len(c["id"]) == 8
