"""End-to-end TikTok test batch generator via live apps/api (:4000) + services/brain (:8000).

Uploads a song + photos, runs /analyze, /concepts, renders 5 diverse clips (2 pov,
1 meme_text, 1 lyric_slideshow, 1 reaction_split), and exports the finished MP4s +
POSTING_GUIDE.md into data/tiktok_ready/.

Usage:
    services/brain/.venv/bin/python services/brain/scripts/generate_tiktok_batch.py \
        --audio data/test_cosmos/song.mp3 \
        --photos-dir data/test_cosmos/photos \
        --title "Irina Rimes – Cosmos" \
        --artist "Irina Rimes"
"""

from __future__ import annotations

import argparse
import shutil
import sys
import time
from pathlib import Path

import httpx


def main() -> int:
    parser = argparse.ArgumentParser(description="Render 5 diverse TikTok test clips end-to-end")
    parser.add_argument("--api", default="http://127.0.0.1:4000", help="HookLab API base URL")
    parser.add_argument("--project-id", default=None, help="Reuse an existing analyzed project ID (skips upload/analyze)")
    parser.add_argument("--audio", type=Path, default=None, help="Path to MP3/WAV file")
    parser.add_argument("--photos-dir", type=Path, default=None, help="Directory with vertical artist/mood photos")
    parser.add_argument("--title", default="Irina Rimes – Cosmos")
    parser.add_argument("--artist", default="Irina Rimes")
    parser.add_argument("--out-dir", type=Path, default=Path("data/tiktok_ready"))
    args = parser.parse_args()

    with httpx.Client(timeout=200.0) as client:
        if args.project_id:
            pid = args.project_id
            proj = client.get(f"{args.api}/api/projects/{pid}").json()
            concepts = client.get(f"{args.api}/api/projects/{pid}/concepts").json()
            print(f"[1-3/5] Reusing project {pid} ({proj.get('title')}) with {len(concepts)} existing concepts")
        else:
            if not args.audio or not args.audio.exists():
                print(f"ERROR: Audio file not found: {args.audio}")
                return 1
            if not args.photos_dir:
                print("ERROR: --photos-dir is required when not using --project-id")
                return 1
            photos = sorted(
                p for p in args.photos_dir.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
            )
            if not photos:
                print(f"ERROR: No photos found in {args.photos_dir}")
                return 1

            # 1. Upload project
            files = [("audio", (args.audio.name, args.audio.read_bytes(), "audio/mpeg"))]
            for p in photos:
                mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
                files.append(("photos", (p.name, p.read_bytes(), mime)))

            r = client.post(
                f"{args.api}/api/projects",
                data={"title": args.title, "artist": args.artist},
                files=files,
            )
            r.raise_for_status()
            proj = r.json()
            pid = proj["id"]
            print(f"[1/5] Created project {pid} ({args.title})")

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

            # 3. Generate 8 concepts (2 per format)
            t0 = time.perf_counter()
            r = client.post(f"{args.api}/api/projects/{pid}/concepts", json={"n": 8})
            r.raise_for_status()
            concepts = r.json()
            print(f"[3/5] Generated {len(concepts)} concepts in {time.perf_counter() - t0:.1f}s")

        # Select 5 diverse clips across all 4 formats
        picked: list[dict] = []
        used: set[str] = set()
        for fmt in ("pov", "pov", "meme_text", "lyric_slideshow", "reaction_split"):
            match = next((c for c in concepts if c["format"] == fmt and c["id"] not in used), None)
            if match:
                picked.append(match)
                used.add(match["id"])
        for c in concepts:
            if len(picked) >= 5:
                break
            if c["id"] not in used:
                picked.append(c)
                used.add(c["id"])

        # 4. Trigger Remotion batch render
        r = client.post(
            f"{args.api}/api/projects/{pid}/render",
            json={"concept_ids": [c["id"] for c in picked]},
        )
        r.raise_for_status()
        new_ids = {c["id"] for c in r.json()}
        print(f"[4/5] Queued {len(new_ids)} clips for Remotion render...")

        t0 = time.perf_counter()
        while True:
            time.sleep(5)
            all_clips = client.get(f"{args.api}/api/projects/{pid}/clips").json()
            clips = [c for c in all_clips if c["id"] in new_ids]
            summary = ", ".join(f"{c['status']}({int(c['progress'] * 100)}%)" for c in clips)
            print(f"      [{time.perf_counter() - t0:.0f}s] {summary}")
            if all(c["status"] in ("done", "error") for c in clips):
                break

        # 5. Export ready-to-post MP4s + POSTING_GUIDE.md
        if args.out_dir.exists():
            for old in args.out_dir.glob("*.mp4"):
                old.unlink()
        args.out_dir.mkdir(parents=True, exist_ok=True)

        concept_map = {c["id"]: c for c in picked}
        guide: list[str] = [
            f"# HookLab — 5 Clipuri Gata de Postat pe TikTok (`{args.title}`, project `{pid}`)\n",
            "Postează-le pe contul tău de test TikTok (la 15–30 min distanță între ele) cu caption-ul și hashtag-urile de mai jos.",
            "Notează **views / likes / shares / comments** la H+15 și H+19, apoi introdu-le în tab-ul **Performanță** → **Valul următor**!\n",
        ]

        done_count = 0
        for idx, clip in enumerate(clips, 1):
            c = concept_map.get(clip["concept_id"])
            if clip["status"] != "done" or not c:
                print(f"      WARN: clip {clip['id']} failed: {clip.get('error')}")
                continue
            src_mp4 = Path(f"data/{pid}/clips/{clip['id']}.mp4")
            dst_name = f"{idx:02d}-{c['format']}-{clip['id']}.mp4"
            shutil.copy2(src_mp4, args.out_dir / dst_name)
            done_count += 1
            tags_str = " ".join(f"#{t}" for t in c["hashtags"])
            guide.append(f"## {idx}. `{dst_name}` (`{c['format']}`, hook `{c['hook_id']}`, clip `{clip['id']}`)")
            if c.get("overlay_text"):
                guide.append(f"- **Overlay:** `{' / '.join(c['overlay_text'])}`")
            guide.append("- **Caption + Hashtag-uri (copy-paste):**")
            guide.append(f"```text\n{c['caption']}\n{tags_str}\n```")
            guide.append(f"- **Rationale:** {c['rationale']}")
            guide.append("- **Metrici reale:** Views: `___` | Likes: `___` | Shares: `___` | Comments: `___` | Watch %: `___`\n")

        guide_path = args.out_dir / "POSTING_GUIDE.md"
        guide_path.write_text("\n".join(guide), encoding="utf-8")
        print(f"[5/5] Packaged {done_count}/5 rendered MP4 clips + {guide_path} (project_id={pid})")
        return 0 if done_count > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
