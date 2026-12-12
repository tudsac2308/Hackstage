"""Extract clean, high-motion, text-free 9:16 video clips STRICTLY from official
Hackstage partner & Global Records artist 1080p/4K videos (zero generic stock, zero AI slop).

Every extracted segment passes:
1. Brightness gate (rejects black fades / underexposed frames)
2. Motion gate (rejects static shots / title cards)
3. Gemini Vision editorial gate (rejects burned-in text, logos, watermarks, ugly framing)

Usage:
    services/brain/.venv/bin/python services/brain/scripts/extract_partner_broll.py --wipe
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

import numpy as np
from PIL import Image
from pydantic import BaseModel, Field

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
BROLL_DIR = REPO_ROOT / "assets" / "broll"
INDEX_PATH = BROLL_DIR / "index.json"

if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from google.genai import types  # noqa: E402
from gemini_client import generate_structured  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("hooklab.partner_broll")

# Official Hackstage partner & Global Records artist video sources (YouTube HD/4K -> zero TikTok burned-in text)
PARTNER_SOURCES: list[dict] = [
    {
        "slug": "beach_please",
        "query": "ytsearch1:Beach Please 2025 official aftermovie",
        "kind": "broll",
        "partner_tags": ["beachplease", "festival", "vară", "mulțime", "energie"],
        "clips_wanted": 3,
    },
    {
        "slug": "the_motans_inainte",
        "query": "ytsearch1:The Motans Inainte sa ne fi nascut official video",
        "kind": "broll",
        "partner_tags": ["globalrecords", "themotans", "melancolie", "noapte", "emoție"],
        "clips_wanted": 2,
    },
    {
        "slug": "irina_rimes_navem",
        "query": "ytsearch1:Irina Rimes N-avem timp official video",
        "kind": "broll",
        "partner_tags": ["globalrecords", "irinarimes", "dor", "nostalgie", "cinema"],
        "clips_wanted": 2,
    },
    {
        "slug": "inna_flashbacks",
        "query": "ytsearch1:INNA Flashbacks official video",
        "kind": "broll",
        "partner_tags": ["globalrecords", "inna", "noapte", "neon", "stil", "club"],
        "clips_wanted": 2,
    },
    {
        "slug": "carlas_dreams",
        "query": "ytsearch1:Carlas Dreams Sub pielea mea official video",
        "kind": "broll",
        "partner_tags": ["globalrecords", "carlasdreams", "noapte", "urban", "intens"],
        "clips_wanted": 2,
    },
    {
        "slug": "alina_eremia",
        "query": "ytsearch1:Alina Eremia Noi official video",
        "kind": "broll",
        "partner_tags": ["globalrecords", "alinaeremia", "dragoste", "apus", "vară"],
        "clips_wanted": 2,
    },
    # Real expressive studio / backstage / listening reaction close-ups from Hackstage partners & artists
    {
        "slug": "react_the_motans_live",
        "query": "ytsearch1:The Motans live session studio Global Records",
        "kind": "reaction",
        "partner_tags": ["globalrecords", "themotans", "reacție", "studio", "emoție"],
        "clips_wanted": 2,
    },
    {
        "slug": "react_irina_live",
        "query": "ytsearch1:Irina Rimes live session studio",
        "kind": "reaction",
        "partner_tags": ["globalrecords", "irinarimes", "reacție", "voce", "emoție"],
        "clips_wanted": 2,
    },
    {
        "slug": "react_selly_backstage",
        "query": "ytsearch1:Selly Beach Please vlog backstage",
        "kind": "reaction",
        "partner_tags": ["selly", "beachplease", "reacție", "hype", "energie"],
        "clips_wanted": 2,
    },
]


class _SegmentReview(BaseModel):
    has_text_or_logo: bool = Field(
        description="True if ANY subtitles, intro/outro credits, channel watermark, or text overlays are visible."
    )
    is_clean_framing: bool = Field(
        description="True if the 9:16 vertical crop looks sharp, well-lit, aesthetically pleasing, and not cut off awkwardly."
    )
    has_expressive_face: bool = Field(
        description="True if a real person's face is clearly visible in close-up/medium close-up (good for reaction_split)."
    )
    tags: list[str] = Field(description="4-6 lowercase Romanian mood/scene tags")
    scene_slug: str = Field(description="2-3 ASCII snake_case words describing the exact shot")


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
    return float(out)


def _extract_frame(video_path: Path, ts: float, out_jpg: Path) -> None:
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
            str(out_jpg),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def _cut_vertical_segment(src: Path, start_s: float, duration_s: float, dst: Path) -> None:
    # Smart center-crop to 9:16 720x1280 30fps, clean color/contrast polish, silent
    vf = (
        "scale=720:1280:force_original_aspect_ratio=increase,"
        "crop=720:1280,"
        "eq=contrast=1.05:saturation=1.07,"
        "fps=30,"
        "format=yuv420p"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{start_s:.2f}",
            "-i",
            str(src),
            "-t",
            f"{duration_s:.2f}",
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
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def _quality_metrics(video_path: Path, tmp_dir: Path) -> tuple[float, float, Path]:
    """Return (mean_brightness, motion_delta, mid_frame_path)."""
    f1 = tmp_dir / f"q1_{video_path.stem}.jpg"
    f2 = tmp_dir / f"q2_{video_path.stem}.jpg"
    fmid = tmp_dir / f"qm_{video_path.stem}.jpg"
    _extract_frame(video_path, 1.0, f1)
    _extract_frame(video_path, 3.0, fmid)
    _extract_frame(video_path, 5.0, f2)

    a1 = np.asarray(Image.open(f1).convert("RGB").resize((180, 320)), dtype=np.float32)
    a2 = np.asarray(Image.open(f2).convert("RGB").resize((180, 320)), dtype=np.float32)
    amid = np.asarray(Image.open(fmid).convert("RGB").resize((180, 320)), dtype=np.float32)
    brightness = float(np.mean(amid))
    motion = float(np.mean(np.abs(a1 - a2)))
    return brightness, motion, fmid


def _review_frame(frame_jpg: Path, wanted_kind: str) -> _SegmentReview:
    img_part = types.Part.from_bytes(data=frame_jpg.read_bytes(), mime_type="image/jpeg")
    prompt = (
        f"Ești un video editor senior care selectează cadre 9:16 din clipuri oficiale Global Records / Beach Please. "
        f"Tip dorit: {wanted_kind}.\n"
        "Evaluează strict acest frame:\n"
        "- `has_text_or_logo`: true dacă vezi ORICE text, subtitrare, titlu, logo TV sau watermark.\n"
        "- `is_clean_framing`: true doar dacă imaginea e clară, bine luminată, cinematografică și încadrată corect pe 9:16.\n"
        "- `has_expressive_face`: true dacă se vede clar fața expresivă a unei persoane (bun pt. reaction_split).\n"
        "- `tags`: 4-6 tag-uri scurte în română (mood, atmosferă, scenă).\n"
        "- `scene_slug`: 2-3 cuvinte ASCII snake_case pentru acest cadru."
    )
    return generate_structured(
        contents=[img_part, prompt],
        response_schema=_SegmentReview,
        temperature=0.1,
        model="gemini-3.5-flash-lite",
    )


def _clean_slug(s: str) -> str:
    return re.sub(r"[^a-z0-9_]+", "_", s.lower()).strip("_")[:24] or "shot"


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract curated partner & Global Records b-roll clips")
    parser.add_argument("--wipe", action="store_true", help="Remove existing MP4s in assets/broll/ before extracting")
    parser.add_argument("--duration", type=float, default=6.0, help="Duration of each extracted shot in seconds")
    args = parser.parse_args()

    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    if args.wipe:
        for old in BROLL_DIR.glob("*.mp4"):
            old.unlink()
        entries: list[dict] = []
    else:
        entries = json.loads(INDEX_PATH.read_text(encoding="utf-8")) if INDEX_PATH.exists() else []

    existing_ids = {e["id"] for e in entries}
    ytdlp_bin = BRAIN_DIR / ".venv" / "bin" / "yt-dlp"

    with tempfile.TemporaryDirectory(prefix="hooklab_partner_") as tmp:
        tmp_dir = Path(tmp)
        for src_cfg in PARTNER_SOURCES:
            slug = src_cfg["slug"]
            wanted_kind = src_cfg["kind"]
            wanted_n = src_cfg["clips_wanted"]
            raw_mp4 = tmp_dir / f"{slug}.mp4"

            logger.info("Fetching official source: %s (%s)...", slug, src_cfg["query"])
            proc = subprocess.run(
                [
                    str(ytdlp_bin),
                    "--no-warnings",
                    "-f",
                    "bestvideo[ext=mp4][height<=1080]/best[ext=mp4]/best",
                    "-o",
                    str(raw_mp4),
                    src_cfg["query"],
                ],
                text=True,
                capture_output=True,
            )
            if proc.returncode != 0 or not raw_mp4.exists():
                logger.warning("Failed to download %s: %s", slug, proc.stderr[-300:])
                continue

            total_dur = _probe_duration(raw_mp4)
            if total_dur < 30.0:
                logger.warning("Skipping %s: too short (%.1fs)", slug, total_dur)
                continue

            # Sample 7 evenly spaced candidate windows inside the safe middle [18%, 82%] (skip credits!)
            start_min = total_dur * 0.18
            start_max = max(start_min + 10.0, total_dur * 0.82 - args.duration)
            candidates_ts = np.linspace(start_min, start_max, num=7)

            kept = 0
            for c_idx, ts in enumerate(candidates_ts, 1):
                if kept >= wanted_n:
                    break
                seg_mp4 = tmp_dir / f"{slug}_seg_{c_idx}.mp4"
                try:
                    _cut_vertical_segment(raw_mp4, float(ts), args.duration, seg_mp4)
                    brightness, motion, mid_jpg = _quality_metrics(seg_mp4, tmp_dir)
                    if brightness < 24.0:
                        logger.info("  skip %s@%.0fs: too dark (brightness=%.1f)", slug, ts, brightness)
                        continue
                    if motion < 5.5:
                        logger.info("  skip %s@%.0fs: too static (motion=%.1f)", slug, ts, motion)
                        continue

                    rev = _review_frame(mid_jpg, wanted_kind)
                    if rev.has_text_or_logo or not rev.is_clean_framing:
                        logger.info(
                            "  skip %s@%.0fs: text=%s framing=%s",
                            slug,
                            ts,
                            rev.has_text_or_logo,
                            rev.is_clean_framing,
                        )
                        continue
                    if wanted_kind == "reaction" and not rev.has_expressive_face:
                        logger.info("  skip %s@%.0fs: no clear face for reaction", slug, ts)
                        continue

                    scene_part = _clean_slug(rev.scene_slug)
                    seq = 1
                    while True:
                        cid = f"gr_{slug.split('_')[0]}_{scene_part}_{seq:02d}"
                        if cid not in existing_ids:
                            break
                        seq += 1

                    dst = BROLL_DIR / f"{cid}.mp4"
                    dst.write_bytes(seg_mp4.read_bytes())

                    tags: list[str] = []
                    for t in list(rev.tags) + list(src_cfg["partner_tags"]):
                        tc = t.strip().lower()
                        if tc and tc not in tags:
                            tags.append(tc)

                    entries.append(
                        {
                            "id": cid,
                            "file": f"assets/broll/{dst.name}",
                            "kind": wanted_kind,
                            "tags": tags,
                            "duration": round(args.duration, 2),
                            "source": "other",
                        }
                    )
                    existing_ids.add(cid)
                    kept += 1
                    logger.info(
                        "  KEPT %s (%s, %.0fs, bright=%.0f, mot=%.1f) tags=%s",
                        cid,
                        wanted_kind,
                        ts,
                        brightness,
                        motion,
                        tags,
                    )
                except Exception as exc:
                    logger.warning("  error on %s@%.0fs: %s", slug, ts, exc)

    INDEX_PATH.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    logger.info(
        "DONE! Saved %d curated partner clips (%d broll, %d reaction) into %s",
        len(entries),
        sum(e["kind"] == "broll" for e in entries),
        sum(e["kind"] == "reaction" for e in entries),
        INDEX_PATH,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
