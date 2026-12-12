"""Live smoke test against real Gemini API using contracts/fixtures/ (and optional real MP3).

Usage:
    services/brain/.venv/bin/python services/brain/scripts/smoke_live.py
    services/brain/.venv/bin/python services/brain/scripts/smoke_live.py --audio /path/to/song.mp3
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
FIXTURES_DIR = REPO_ROOT / "contracts" / "fixtures"

if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from analyzer import analyze_song  # noqa: E402
from concepts import generate_concepts  # noqa: E402
from config import GEMINI_API_KEY, GEMINI_MODEL  # noqa: E402
from models import Clip, Concept, Project  # noqa: E402
from next_wave import generate_next_wave  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Live Gemini smoke test for HookLab Brain")
    parser.add_argument("--audio", type=str, default=None, help="Optional path to real MP3/WAV for /analyze")
    parser.add_argument("--n", type=int, default=4, help="Number of concepts to generate")
    args = parser.parse_args()

    print(f"Model: {GEMINI_MODEL} | GEMINI_API_KEY set: {bool(GEMINI_API_KEY)}")
    if not GEMINI_API_KEY:
        print("ERROR: GEMINI_API_KEY is missing in .env")
        return 1

    project_data = json.loads((FIXTURES_DIR / "project.json").read_text(encoding="utf-8"))
    project = Project.model_validate(project_data)

    if args.audio:
        t0 = time.perf_counter()
        analysis = analyze_song(args.audio)
        print(f"\n=== /analyze ({time.perf_counter() - t0:.1f}s) ===")
        print(f"Duration={analysis.duration}s BPM={analysis.bpm} Lang={analysis.language}")
        print(f"Mood={analysis.mood} | Themes={analysis.themes}")
        for h in analysis.hooks:
            print(f"  {h.id}: {h.start}s-{h.end}s score={h.score} [{h.label}] -> {h.lyrics[:80]}")
        project = project.model_copy(update={"analysis": analysis})

    t0 = time.perf_counter()
    concepts = generate_concepts(project, n=args.n)
    print(f"\n=== /concepts ({time.perf_counter() - t0:.1f}s, count={len(concepts)}) ===")
    for i, c in enumerate(concepts, 1):
        print(f"  {i}. [{c.format}] hook={c.hook_id} overlay={c.overlay_text} | caption={c.caption!r} | broll={c.broll} rf={c.reaction_face}")

    fixture_concepts = [Concept.model_validate(x) for x in json.loads((FIXTURES_DIR / "concepts.json").read_text(encoding="utf-8"))]
    fixture_clips = [Clip.model_validate(x) for x in json.loads((FIXTURES_DIR / "clips.json").read_text(encoding="utf-8"))]

    t0 = time.perf_counter()
    nw = generate_next_wave(project, fixture_concepts, fixture_clips, n=args.n)
    print(f"\n=== /next-wave ({time.perf_counter() - t0:.1f}s, count={len(nw.concepts)}) ===")
    print(f"  Best: format={nw.insight.best_format}, hook={nw.insight.best_hook_id}")
    print(f"  Summary: {nw.insight.summary}")
    for i, c in enumerate(nw.concepts, 1):
        print(f"  {i}. [wave {c.wave}][{c.format}] hook={c.hook_id} overlay={c.overlay_text} | caption={c.caption!r}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
