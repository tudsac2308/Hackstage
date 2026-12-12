"""Crawl real performance metadata (views, likes, shares, comments, captions, hashtags)
from Romanian music & Hackstage partner TikTok accounts via yt-dlp, compute top viral
patterns, and save services/brain/trends.json for data-driven concept generation.

Usage:
    services/brain/.venv/bin/python services/brain/scripts/crawl_trends.py
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from pydantic import BaseModel, Field

BRAIN_DIR = Path(__file__).resolve().parent.parent
TRENDS_PATH = BRAIN_DIR / "trends.json"

if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from gemini_client import generate_structured  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("hooklab.crawl_trends")

DEFAULT_ACCOUNTS = [
    "globalrecords",
    "irinarimes",
    "themotans",
    "inna",
    "alinaeremia",
    "erika.isac",
    "beachplease",
    "selly",
]


class _TrendPattern(BaseModel):
    name: str = Field(description="Short Romanian name for the viral format/angle")
    hook_structure: str = Field(description="Concrete Romanian text/hook template seen in top posts")
    why_it_works: str = Field(description="1-sentence data-backed explanation referencing views/engagement")
    best_formats: list[str] = Field(description="Which HookLab formats fit best: pov, meme_text, lyric_slideshow, reaction_split")
    example_accounts: list[str] = Field(default_factory=list)


class _DistilledTrends(BaseModel):
    patterns: list[_TrendPattern] = Field(default_factory=list)
    winning_tone_rules: list[str] = Field(default_factory=list)
    top_hashtags_ro: list[str] = Field(default_factory=list)


def _extract_hashtags(text: str) -> list[str]:
    return [m.lower() for m in re.findall(r"#([A-Za-z0-9_ăâîșțĂÂÎȘȚ]+)", text or "")]


def _crawl_account(handle: str, limit: int) -> list[dict]:
    ytdlp_bin = BRAIN_DIR / ".venv" / "bin" / "yt-dlp"
    url = f"https://www.tiktok.com/@{handle}"
    cmd = [
        str(ytdlp_bin),
        "--no-warnings",
        "--ignore-errors",
        "--skip-download",
        "--dump-json",
        "--playlist-end",
        str(limit),
        url,
    ]
    logger.info("Crawling metadata from @%s (limit=%d)...", handle, limit)
    proc = subprocess.run(cmd, text=True, capture_output=True)
    posts: list[dict] = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            meta = json.loads(line)
        except Exception:
            continue
        views = int(meta.get("view_count") or 0)
        likes = int(meta.get("like_count") or 0)
        shares = int(meta.get("repost_count") or 0)
        comments = int(meta.get("comment_count") or 0)
        desc = (meta.get("description") or meta.get("title") or "").strip()
        dur = float(meta.get("duration") or 0.0)
        if views <= 0 and not desc:
            continue
        eng_rate = round(((likes + 3 * shares + 2 * comments) / max(views, 1)) * 100.0, 2)
        posts.append(
            {
                "account": f"@{handle}",
                "id": str(meta.get("id") or ""),
                "url": meta.get("webpage_url") or "",
                "views": views,
                "likes": likes,
                "shares": shares,
                "comments": comments,
                "engagement_pct": eng_rate,
                "duration": round(dur, 1),
                "description": desc[:260],
                "hashtags": _extract_hashtags(desc),
            }
        )
    logger.info("  -> Collected %d posts from @%s", len(posts), handle)
    return posts


def main() -> int:
    parser = argparse.ArgumentParser(description="Crawl real TikTok trend data from Romanian music accounts")
    parser.add_argument("--limit", type=int, default=15, help="Posts per account")
    parser.add_argument("--accounts", nargs="*", default=DEFAULT_ACCOUNTS)
    args = parser.parse_args()

    all_posts: list[dict] = []
    for handle in args.accounts:
        all_posts.extend(_crawl_account(handle, limit=args.limit))

    if not all_posts:
        logger.error("No posts crawled from TikTok.")
        return 1

    # Rank by blended reach + engagement (weighted toward real views & shares)
    max_views = max((p["views"] for p in all_posts), default=1) or 1
    for p in all_posts:
        p["viral_score"] = round(
            (p["views"] / max_views) * 0.65 + min(1.0, p["engagement_pct"] / 25.0) * 0.35,
            4,
        )

    top_posts = sorted(all_posts, key=lambda x: (x["views"], x["viral_score"]), reverse=True)[:30]
    hashtag_counts = Counter(tag for p in top_posts for tag in p["hashtags"])
    top_tags = [tag for tag, _ in hashtag_counts.most_common(20)]

    # Distill actionable viral patterns using Gemini from REAL crawled posts
    post_lines = "\n".join(
        f"- {p['account']} | {p['views']:,} views, {p['likes']:,} likes, {p['shares']:,} shares, {p['duration']}s | \"{p['description']}\""
        for p in top_posts[:25]
    )
    prompt = f"""Ai mai jos TOP 25 postări REALE de pe TikTok România (Global Records, artiști RO, Beach Please, Selly) sortate după views reale:

{post_lines}

Hashtag-uri cele mai frecvente în top: {', '.join(top_tags)}

Extrage STRICT din aceste date reale (nu inventa clișee generice!):
1. `patterns`: 6-8 pattern-uri/unghiuri virale concrete care apar în postările cu cele mai multe views (cu structură reală de hook în română și de ce prinde bazat pe cifrele de mai sus).
2. `winning_tone_rules`: 5 reguli concrete de stil/ton observate în caption-urile reale de succes din România (lungime, emoji, adresare directă, autoironie, întrebări etc.).
3. `top_hashtags_ro`: top 12 hashtag-uri reale (fără `#`) din piața RO de muzică.
"""

    distilled = generate_structured(
        contents=prompt,
        response_schema=_DistilledTrends,
        system_instruction="Ești un analist de date TikTok pentru industria muzicală din România. Extragi pattern-uri strict din date reale.",
        temperature=0.3,
    )

    output = {
        "crawled_at": datetime.now(timezone.utc).isoformat(),
        "accounts": [f"@{a}" for a in args.accounts],
        "total_posts_analyzed": len(all_posts),
        "top_hashtags": distilled.top_hashtags_ro or top_tags[:12],
        "winning_tone_rules": distilled.winning_tone_rules,
        "patterns": [p.model_dump() for p in distilled.patterns],
        "top_posts_sample": top_posts[:15],
    }
    TRENDS_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    logger.info(
        "Saved %s (%d posts analyzed, %d viral patterns distilled)",
        TRENDS_PATH,
        len(all_posts),
        len(distilled.patterns),
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
