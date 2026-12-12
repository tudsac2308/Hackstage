"""End-to-end TikTok test batch generator via live apps/api (:4000) + services/brain (:8000).

Uploads a song + real video/photo artist clips, runs /analyze + /concepts, renders 5
diverse clips (2 pov, 1 meme_text, 1 lyric_slideshow, 1 reaction_split), and exports
the finished MP4s + POSTING_GUIDE.md into data/tiktok_ready/.

Usage:
    services/brain/.venv/bin/python services/brain/scripts/generate_tiktok_batch.py \
        --audio data/test_cosmos/song.mp3 \
        --photos-dir data/test_cosmos/photos \
        --title "Irina Rimes – Cosmos" \
        --artist "Irina Rimes" \
        --chrome "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

MEDIA_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov"}


def _mime_for(path: Path) -> str:
    ext = path.suffix.lower()
    if ext == ".mp4":
        return "video/mp4"
    if ext == ".mov":
        return "video/quicktime"
    if ext == ".png":
        return "image/png"
    if ext == ".webp":
        return "image/webp"
    return "image/jpeg"


def _render_via_remotion_cli(
    api_base: str,
    proj: dict,
    picked: list[dict],
    out_dir: Path,
    chrome_path: str,
) -> list[tuple[dict, Path]]:
    broll_map = {
        b["id"]: f"{api_base}/files/assets/{b['file'].removeprefix('assets/')}"
        for b in json.loads(Path("assets/broll/index.json").read_text(encoding="utf-8"))
    }
    hooks_by_id = {h["id"]: h for h in proj["analysis"]["hooks"]}
    rendered: list[tuple[dict, Path]] = []

    with tempfile.TemporaryDirectory(prefix="hooklab_render_") as tmp:
        for idx, c in enumerate(picked, 1):
            h = hooks_by_id.get(c["hook_id"]) or proj["analysis"]["hooks"][0]
            start, end = float(h["start"]), float(h["end"])
            rel_lyrics = []
            for ln in proj["analysis"]["lyrics"]:
                if ln["end"] > start and ln["start"] < end:
                    entry = {
                        "start": max(0.0, ln["start"] - start),
                        "end": max(0.0, ln["end"] - start),
                        "text": ln["text"],
                    }
                    if ln.get("words"):
                        entry["words"] = [
                            {
                                "start": max(0.0, w["start"] - start),
                                "end": max(0.0, w["end"] - start),
                                "text": w["text"],
                            }
                            for w in ln["words"]
                            if w["end"] > start and w["start"] < end
                        ]
                    rel_lyrics.append(entry)

            props = {
                "format": c["format"],
                "audio_src": f"{api_base}{proj['audio_url']}",
                "hook": {"start": start, "end": end},
                "overlay_text": c["overlay_text"],
                "lyrics": rel_lyrics,
                "photos": [f"{api_base}{p}" for p in proj["photos"]],
                "broll": [broll_map[b] for b in c.get("broll", []) if b in broll_map],
                "bpm": proj["analysis"]["bpm"],
                "style": c["style"],
            }
            if c.get("reaction_face") and c["reaction_face"] in broll_map:
                props["reaction_face"] = broll_map[c["reaction_face"]]

            props_file = Path(tmp) / f"{c['id']}.json"
            props_file.write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
            dst_name = f"{idx:02d}-{c['format']}-{c['id']}.mp4"
            dst_mp4 = out_dir / dst_name
            print(f"      [{idx}/{len(picked)}] Rendering {dst_name} (hook={c['hook_id']}, broll={len(props['broll'])})...")
            subprocess.run(
                [
                    "apps/render/node_modules/.bin/remotion",
                    "render",
                    "apps/render/src/index.ts",
                    "HookClip",
                    str(dst_mp4),
                    "--props",
                    str(props_file),
                    "--browser-executable",
                    chrome_path,
                    "--concurrency",
                    "2",
                    "--codec",
                    "h264",
                    "--log",
                    "error",
                ],
                check=True,
            )
            print(f"      DONE {dst_name} ({dst_mp4.stat().st_size // 1024} KB)")
            rendered.append((c, dst_mp4))
    return rendered


def main() -> int:
    parser = argparse.ArgumentParser(description="Render 5 diverse real-video TikTok clips end-to-end")
    parser.add_argument("--api", default="http://127.0.0.1:4000", help="HookLab API base URL")
    parser.add_argument("--audio", type=Path, required=True, help="Path to MP3/WAV file")
    parser.add_argument("--photos-dir", type=Path, required=True, help="Directory with vertical MP4/photo artist clips")
    parser.add_argument("--title", default="Irina Rimes – Cosmos")
    parser.add_argument("--artist", default="Irina Rimes")
    parser.add_argument("--out-dir", type=Path, default=Path("data/tiktok_ready"))
    parser.add_argument(
        "--chrome",
        default=None,
        help="Optional Chrome executable path to render via Remotion CLI (useful on macOS arm64)",
    )
    args = parser.parse_args()

    if not args.audio.exists():
        print(f"ERROR: Audio file not found: {args.audio}")
        return 1

    media_files = sorted(p for p in args.photos_dir.iterdir() if p.suffix.lower() in MEDIA_EXTS)
    if not media_files:
        print(f"ERROR: No photos/videos found in {args.photos_dir}")
        return 1

    with httpx.Client(timeout=200.0) as client:
        # 1. Upload project
        files = [("audio", (args.audio.name, args.audio.read_bytes(), "audio/mpeg"))]
        for p in media_files:
            files.append(("photos", (p.name, p.read_bytes(), _mime_for(p))))

        r = client.post(
            f"{args.api}/api/projects",
            data={"title": args.title, "artist": args.artist},
            files=files,
        )
        r.raise_for_status()
        proj = r.json()
        pid = proj["id"]
        print(f"[1/5] Created project {pid} ({args.title}, {len(media_files)} artist media files)")

        # 2. Analyze via Brain
        t0 = time.perf_counter()
        r = client.post(f"{args.api}/api/projects/{pid}/analyze")
        r.raise_for_status()
        proj = r.json()
        fb = r.headers.get("x-hooklab-fallback")
        analysis = proj["analysis"]
        print(
            f"[2/5] Analyzed in {time.perf_counter() - t0:.1f}s (fallback={fb}) "
            f"| BPM={analysis['bpm']} | hooks={len(analysis['hooks'])} | lyrics={len(analysis['lyrics'])}"
        )
        for h in analysis["hooks"]:
            print(f"      {h['id']}: {h['start']}s-{h['end']}s [{h['label']}] score={h['score']} | {h['lyrics'][:70]}")

        # 3. Generate 8 concepts
        t0 = time.perf_counter()
        r = client.post(f"{args.api}/api/projects/{pid}/concepts", json={"n": 8})
        r.raise_for_status()
        concepts = r.json()
        print(f"[3/5] Generated {len(concepts)} concepts in {time.perf_counter() - t0:.1f}s")

        # Pick 5 diverse clips across all 4 formats (preferring hooks that have lyrics for lyric_slideshow)
        lyric_hooks = {
            h["id"]
            for h in analysis["hooks"]
            if any(ln["end"] > h["start"] and ln["start"] < h["end"] for ln in analysis["lyrics"])
        }
        picked: list[dict] = []
        used: set[str] = set()
        for fmt in ("pov", "pov", "meme_text", "lyric_slideshow", "reaction_split"):
            candidates = [c for c in concepts if c["format"] == fmt and c["id"] not in used]
            if fmt == "lyric_slideshow" and lyric_hooks:
                match = next((c for c in candidates if c["hook_id"] in lyric_hooks), None) or (candidates[0] if candidates else None)
            else:
                match = candidates[0] if candidates else None
            if match:
                picked.append(match)
                used.add(match["id"])
        for c in concepts:
            if len(picked) >= 5:
                break
            if c["id"] not in used:
                picked.append(c)
                used.add(c["id"])

        # Prepare output directory
        if args.out_dir.exists():
            for old in args.out_dir.glob("*.mp4"):
                old.unlink()
        args.out_dir.mkdir(parents=True, exist_ok=True)

        # 4. Render
        print(f"[4/5] Rendering {len(picked)} clips...")
        rendered: list[tuple[dict, Path]] = []
        if args.chrome:
            rendered = _render_via_remotion_cli(args.api, proj, picked, args.out_dir, args.chrome)
        else:
            r = client.post(f"{args.api}/api/projects/{pid}/render", json={"concept_ids": [c["id"] for c in picked]})
            r.raise_for_status()
            new_ids = {c["id"] for c in r.json()}
            t0 = time.perf_counter()
            while True:
                time.sleep(5)
                all_clips = client.get(f"{args.api}/api/projects/{pid}/clips").json()
                clips = [c for c in all_clips if c["id"] in new_ids]
                print(f"      [{time.perf_counter() - t0:.0f}s] " + ", ".join(f"{c['status']}({int(c['progress']*100)}%)" for c in clips))
                if all(c["status"] in ("done", "error") for c in clips):
                    break
            concept_map = {c["id"]: c for c in picked}
            for idx, clip in enumerate(clips, 1):
                c = concept_map.get(clip["concept_id"])
                if clip["status"] == "done" and c:
                    src = Path(f"data/{pid}/clips/{clip['id']}.mp4")
                    dst = args.out_dir / f"{idx:02d}-{c['format']}-{clip['id']}.mp4"
                    shutil.copy2(src, dst)
                    rendered.append((c, dst))

        # 5. Write POSTING_GUIDE.md
        guide: list[str] = [
            f"# HookLab — 5 Clipuri Video Reale pt. TikTok (`{args.title}`, project `{pid}`)\n",
            "100% video real cu mișcare reală (cadre din clipul oficial + b-roll real fără text ars + reacții video reale, zero poze statice).\n",
        ]
        for idx, (c, mp4_path) in enumerate(rendered, 1):
            tags_str = " ".join(f"#{t}" for t in c["hashtags"])
            guide.append(f"## {idx}. `{mp4_path.name}` (`{c['format']}` · hook `{c['hook_id']}`)")
            if c.get("overlay_text"):
                guide.append(f"- **Overlay:** `{' / '.join(c['overlay_text'])}`")
            if c.get("broll"):
                guide.append(f"- **Montaj b-roll:** {', '.join(c['broll'])}")
            if c.get("reaction_face"):
                guide.append(f"- **Reacție video reală:** `{c['reaction_face']}`")
            guide.append("- **Caption + Hashtag-uri (copy-paste):**")
            guide.append(f"```text\n{c['caption']}\n{tags_str}\n```")
            guide.append("- **Metrici reale:** Views: `___` | Likes: `___` | Shares: `___` | Comments: `___` | Watch %: `___`\n")

        guide_path = args.out_dir / "POSTING_GUIDE.md"
        guide_path.write_text("\n".join(guide), encoding="utf-8")
        print(f"[5/5] Packaged {len(rendered)}/5 real-video MP4 clips + {guide_path} (project_id={pid})")
        return 0 if rendered else 1


if __name__ == "__main__":
    sys.exit(main())
