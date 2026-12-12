"""Scan assets/broll/*.mp4 and build/update assets/broll/index.json using ffprobe.

Usage:
    services/brain/.venv/bin/python services/brain/scripts/index_broll.py
    services/brain/.venv/bin/python services/brain/scripts/index_broll.py --source veo
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
BROLL_DIR = REPO_ROOT / "assets" / "broll"
INDEX_PATH = BROLL_DIR / "index.json"

# Keyword-to-Romanian tag inference from filenames
KEYWORD_TAGS: dict[str, list[str]] = {
    "city": ["oraș", "stradă"],
    "night": ["noapte", "singurătate"],
    "neon": ["neon", "noapte"],
    "car": ["mașină", "drum"],
    "rain": ["ploaie", "melancolie"],
    "beach": ["mare", "vară"],
    "sunset": ["apus", "nostalgie"],
    "summer": ["vară", "vacanță"],
    "bedroom": ["cameră", "noapte", "dor"],
    "party": ["petrecere", "energie", "dans"],
    "club": ["club", "drop", "energie"],
    "concert": ["concert", "muzică", "energie"],
    "couple": ["dragoste", "cuplu", "romantic"],
    "coffee": ["cafenea", "gânduri"],
    "gym": ["sală", "ambiție", "motivație"],
    "studio": ["studio", "muzică"],
    "train": ["plecare", "dor"],
    "shock": ["șoc", "surpriză", "drop"],
    "vibing": ["vibe", "dans", "fericire"],
    "emotional": ["emoție", "melancolie", "dor"],
    "stankface": ["drop", "bass", "energie"],
    "chills": ["fiori", "refren", "emoție"],
    "hype": ["hype", "drop", "energie"],
    "tears": ["despărțire", "dor", "melancolie"],
}


def probe_duration(video_path: Path) -> float:
    """Return video duration in seconds via ffprobe (defaults to 6.0 on error)."""
    try:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(video_path),
            ],
            text=True,
        ).strip()
        return round(float(out), 2)
    except Exception:
        return 6.0


def infer_tags(stem: str, kind: str) -> list[str]:
    tokens = stem.lower().replace("-", "_").split("_")
    tags: list[str] = []
    for tok in tokens:
        for t in KEYWORD_TAGS.get(tok, []):
            if t not in tags:
                tags.append(t)
    if not tags:
        tags = ["reacție", "surpriză"] if kind == "reaction" else ["vibe", "estetic"]
    return tags


def main() -> int:
    parser = argparse.ArgumentParser(description="Index assets/broll/*.mp4 into index.json")
    parser.add_argument(
        "--source",
        choices=["veo", "pexels", "nano_banana", "other"],
        default="veo",
        help="Default source for newly discovered clips",
    )
    args = parser.parse_args()

    BROLL_DIR.mkdir(parents=True, exist_ok=True)

    existing_by_id: dict[str, dict] = {}
    if INDEX_PATH.exists():
        try:
            for item in json.loads(INDEX_PATH.read_text(encoding="utf-8")):
                existing_by_id[item["id"]] = item
        except Exception:
            pass

    mp4_files = sorted(BROLL_DIR.glob("*.mp4"))
    entries: list[dict] = []
    for mp4 in mp4_files:
        clip_id = mp4.stem
        prev = existing_by_id.get(clip_id, {})
        kind = prev.get("kind") or ("reaction" if "reaction" in clip_id.lower() else "broll")
        tags = prev.get("tags") or infer_tags(clip_id, kind)
        source = prev.get("source") or args.source
        duration = probe_duration(mp4)

        entries.append(
            {
                "id": clip_id,
                "file": f"assets/broll/{mp4.name}",
                "kind": kind,
                "tags": tags,
                "duration": duration,
                "source": source,
            }
        )

    INDEX_PATH.write_text(
        json.dumps(entries, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"Indexed {len(entries)} clips into {INDEX_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
