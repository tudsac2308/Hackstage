"""Generate vertical 9:16 reaction clips, aesthetic b-roll clips, and artist photo remixes
using Google's Nano Banana 3 (`gemini-nano-banana-3`) + ffmpeg motion animation.

Examples:
    # Generate 3 realistic 2-beat TikTok reaction MP4s into assets/broll/ + index.json:
    services/brain/.venv/bin/python services/brain/scripts/generate_nano_banana.py --mode reaction --count 3

    # Generate 4 cinematic vertical b-roll MP4s into assets/broll/ + index.json:
    services/brain/.venv/bin/python services/brain/scripts/generate_nano_banana.py --mode broll --count 4

    # Remix a Global Records artist photo into 4 mood-matched 9:16 photos for demo:
    services/brain/.venv/bin/python services/brain/scripts/generate_nano_banana.py \
        --mode artist-remix --artist-photo path/to/artist.jpg --mood "melancolic, noapte neon, vară" --out-dir data/remix_demo
"""

from __future__ import annotations

import argparse
import io
import json
import logging
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

BRAIN_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BRAIN_DIR.parent.parent
BROLL_DIR = REPO_ROOT / "assets" / "broll"
INDEX_PATH = BROLL_DIR / "index.json"

if str(BRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(BRAIN_DIR))

from google.genai import types  # noqa: E402
from gemini_client import get_client  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("hooklab.nano_banana")

NANO_BANANA_MODEL = "gemini-nano-banana-3"

REACTION_PRESETS: list[dict] = [
    {
        "id": "nb_reaction_shock_01",
        "tags": ["șoc", "surpriză", "drop", "căști", "wow"],
        "frame_a": (
            "Authentic vertical 9:16 TikTok front-camera smartphone photo of a fictional young Romanian adult (early 20s) "
            "wearing matte black over-ear headphones in a dimly lit bedroom with soft purple and cyan LED strip lights in background, "
            "relaxed curious expression just pressing play on a song, natural skin texture, slight smartphone grain, no text."
        ),
        "frame_b": (
            "Keep the EXACT same person, clothes, headphones, lighting, and bedroom background from the reference image. "
            "Now capture the moment 2 seconds later when the beat drops: eyes wide open in genuine shock, jaw dropped, "
            "one hand raised near headphones in amazed disbelief. Natural authentic TikTok selfie photo, no text."
        ),
    },
    {
        "id": "nb_reaction_emotional_02",
        "tags": ["melancolie", "dor", "emoție", "tristețe", "căști"],
        "frame_a": (
            "Authentic vertical 9:16 TikTok front-camera photo of a fictional young woman in her early 20s wearing white wired earbuds "
            "sitting on a cozy bed at night with warm fairy lights blurred behind her, calm pensive expression listening to music, "
            "natural smartphone lighting, no text."
        ),
        "frame_b": (
            "Keep the EXACT same woman, clothes, earbuds, bedroom and warm fairy lights from the reference image. "
            "Now capture her deeply moved by a heartbreaking lyric: glassy emotional eyes, bittersweet hand over her heart, "
            "slightly tilted head feeling the music intensely. Authentic smartphone photo, no text."
        ),
    },
    {
        "id": "nb_reaction_stankface_03",
        "tags": ["drop", "hard", "bass", "trap", "energie"],
        "frame_a": (
            "Authentic vertical 9:16 TikTok front-camera photo of a fictional stylish young guy in his early 20s wearing hoodie and over-ear headphones "
            "in a dark room with subtle neon blue backlight, skeptical arms-crossed look before a beat starts, realistic smartphone photo, no text."
        ),
        "frame_b": (
            "Keep the EXACT same guy, hoodie, headphones, lighting, and room from the reference image. "
            "Now capture his iconic impressed 'stank face' reaction to a filthy bass drop: scrunched nose, raised eyebrows, "
            "nodding hard in respect, pointing at the camera. Authentic smartphone selfie photo, no text."
        ),
    },
    {
        "id": "nb_reaction_chills_04",
        "tags": ["fiori", "refren", "emoție", "surpriză", "voce"],
        "frame_a": (
            "Authentic vertical 9:16 TikTok front-camera photo of a fictional young person in their early 20s sitting in a parked car at night "
            "with blurred city bokeh lights outside the window, wearing earbuds, casual chill look waiting for the chorus, smartphone photo, no text."
        ),
        "frame_b": (
            "Keep the EXACT same person, car interior, clothes, earbuds, and night city bokeh from the reference image. "
            "Now capture them getting instant goosebumps as the vocal chorus hits: hand covering mouth in awe, eyes sparkling, "
            "leaning forward excitedly. Authentic smartphone selfie, no text."
        ),
    },
    {
        "id": "nb_reaction_hype_05",
        "tags": ["hype", "petrecere", "energie", "dans", "fericire"],
        "frame_a": (
            "Authentic vertical 9:16 TikTok front-camera photo of a fictional energetic young woman in her early 20s with headphones "
            "in a room lit with warm magenta LED lights, playful anticipatory smile before the beat kicks in, realistic phone photo, no text."
        ),
        "frame_b": (
            "Keep the EXACT same woman, outfit, headphones, and magenta LED room from the reference image. "
            "Now capture pure hype energy as the upbeat chorus hits: big joyful laugh, hands up vibing to the rhythm, "
            "slight natural motion feel. Authentic TikTok phone photo, no text."
        ),
    },
]

BROLL_PRESETS: list[dict] = [
    {
        "id": "nb_city_night_01",
        "tags": ["oraș", "noapte", "neon", "singurătate", "melancolie"],
        "prompt": (
            "Vertical 9:16 authentic handheld smartphone photograph of a rain-slicked European city street at 2am, "
            "glowing magenta and cyan neon signs reflecting on wet asphalt, distant blurred headlights, moody cinematic TikTok aesthetic, "
            "no people faces, no text, no watermarks."
        ),
    },
    {
        "id": "nb_car_rain_02",
        "tags": ["mașină", "ploaie", "noapte", "melancolie", "dor"],
        "prompt": (
            "Vertical 9:16 POV smartphone photo from inside a car passenger seat at night, sharp raindrops clinging to the side window, "
            "warm red and amber traffic lights blurred into dreamy bokeh outside, cozy melancholic late-night drive aesthetic, no text."
        ),
    },
    {
        "id": "nb_bedroom_3am_03",
        "tags": ["cameră", "noapte", "telefon", "dor", "insomnie"],
        "prompt": (
            "Vertical 9:16 moody aesthetic smartphone photo of a dark cozy bedroom at 3am, rumpled sheets with a softly glowing smartphone face-down, "
            "faint blue city light coming through sheer curtains, purple LED ambient glow on wall, lonely nostalgic mood, no text."
        ),
    },
    {
        "id": "nb_beach_sunset_04",
        "tags": ["vară", "mare", "apus", "nostalgie", "libertate"],
        "prompt": (
            "Vertical 9:16 warm nostalgic smartphone photo of a summer Black Sea beach at golden hour sunset, "
            "pink and orange sky reflecting on gentle waves, warm lens flare, 35mm film grain aesthetic, carefree summer memory vibe, no text."
        ),
    },
    {
        "id": "nb_club_lasers_05",
        "tags": ["club", "petrecere", "drop", "energie", "dansabil"],
        "prompt": (
            "Vertical 9:16 authentic smartphone photo inside a packed dark underground club, dramatic cyan and magenta laser beams slicing through haze, "
            "blurred silhouettes of dancing hands in the air, high-energy nightlife vibe, no recognizable faces, no text."
        ),
    },
]


def _generate_image(prompt: str, ref_image: Image.Image | None = None) -> Image.Image:
    client = get_client()
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is not configured in .env")

    contents: list = [prompt]
    if ref_image is not None:
        buf = io.BytesIO()
        ref_image.save(buf, format="PNG")
        contents = [
            types.Part.from_bytes(data=buf.getvalue(), mime_type="image/png"),
            prompt,
        ]

    config = types.GenerateContentConfig(
        response_modalities=["IMAGE"],
        image_config=types.ImageConfig(aspect_ratio="9:16", image_size="1K"),
    )
    resp = client.models.generate_content(
        model=NANO_BANANA_MODEL,
        contents=contents,
        config=config,
    )

    for cand in resp.candidates or []:
        for part in (cand.content.parts if cand.content else []):
            if part.inline_data and part.inline_data.data:
                return Image.open(io.BytesIO(part.inline_data.data)).convert("RGB")
    raise RuntimeError("Nano Banana 3 did not return an image part")


def _animate_single_image_to_mp4(img_path: Path, out_mp4: Path, duration: float = 7.0) -> None:
    """Create a smooth 720x1280 30fps Ken Burns slow-zoom vertical MP4 via ffmpeg."""
    frames = int(duration * 30)
    # Pre-scale to 1080x1920 so zoompan stays sharp with zero jitter
    vf = (
        f"scale=1080:1920:force_original_aspect_ratio=increase,"
        f"crop=1080:1920,"
        f"zoompan=z='min(zoom+0.0006,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=720x1280:fps=30,"
        f"format=yuv420p"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loop",
            "1",
            "-i",
            str(img_path),
            "-vf",
            vf,
            "-t",
            str(duration),
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "22",
            "-movflags",
            "+faststart",
            str(out_mp4),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def _animate_reaction_pair_to_mp4(img_a: Path, img_b: Path, out_mp4: Path) -> float:
    """Animate Frame A (2.0s anticipation) -> punchy cut into Frame B (4.5s reaction zoom)."""
    dur_a, dur_b = 2.0, 4.5
    frames_a, frames_b = int(dur_a * 30), int(dur_b * 30)
    filter_complex = (
        f"[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
        f"zoompan=z='min(zoom+0.0005,1.04)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames_a}:s=720x1280:fps=30,setpts=PTS-STARTPTS[va];"
        f"[1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
        f"zoompan=z='1.06+0.0008*on':x='iw/2-(iw/zoom/2)+sin(on/3)*4':y='ih/2-(ih/zoom/2)+cos(on/4)*3':d={frames_b}:s=720x1280:fps=30,setpts=PTS-STARTPTS[vb];"
        f"[va][vb]concat=n=2:v=1:a=0,format=yuv420p[vout]"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loop",
            "1",
            "-t",
            str(dur_a),
            "-i",
            str(img_a),
            "-loop",
            "1",
            "-t",
            str(dur_b),
            "-i",
            str(img_b),
            "-filter_complex",
            filter_complex,
            "-map",
            "[vout]",
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "22",
            "-movflags",
            "+faststart",
            str(out_mp4),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return dur_a + dur_b


def _upsert_index(new_entries: list[dict]) -> None:
    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    existing: list[dict] = []
    if INDEX_PATH.exists():
        try:
            existing = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
        except Exception:
            existing = []
    by_id = {item["id"]: item for item in existing}
    for entry in new_entries:
        by_id[entry["id"]] = entry
    INDEX_PATH.write_text(
        json.dumps(list(by_id.values()), indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def run_reaction_mode(count: int) -> None:
    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    created: list[dict] = []
    with tempfile.TemporaryDirectory(prefix="hooklab_nb_") as tmp:
        tmp_path = Path(tmp)
        for preset in REACTION_PRESETS[:count]:
            cid = preset["id"]
            logger.info("Generating 2-beat Nano Banana 3 reaction: %s ...", cid)
            img_a = _generate_image(preset["frame_a"])
            img_b = _generate_image(preset["frame_b"], ref_image=img_a)
            pa = tmp_path / f"{cid}_a.png"
            pb = tmp_path / f"{cid}_b.png"
            img_a.save(pa)
            img_b.save(pb)

            out_mp4 = BROLL_DIR / f"{cid}.mp4"
            dur = _animate_reaction_pair_to_mp4(pa, pb, out_mp4)
            created.append(
                {
                    "id": cid,
                    "file": f"assets/broll/{out_mp4.name}",
                    "kind": "reaction",
                    "tags": preset["tags"],
                    "duration": dur,
                    "source": "nano_banana",
                }
            )
            logger.info("Saved %s (%.1fs)", out_mp4.name, dur)
    _upsert_index(created)
    logger.info("Updated %s with %d reaction clip(s).", INDEX_PATH, len(created))


def run_broll_mode(count: int) -> None:
    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    created: list[dict] = []
    with tempfile.TemporaryDirectory(prefix="hooklab_nb_") as tmp:
        tmp_path = Path(tmp)
        for preset in BROLL_PRESETS[:count]:
            cid = preset["id"]
            logger.info("Generating Nano Banana 3 b-roll: %s ...", cid)
            img = _generate_image(preset["prompt"])
            p = tmp_path / f"{cid}.png"
            img.save(p)
            out_mp4 = BROLL_DIR / f"{cid}.mp4"
            _animate_single_image_to_mp4(p, out_mp4, duration=7.0)
            created.append(
                {
                    "id": cid,
                    "file": f"assets/broll/{out_mp4.name}",
                    "kind": "broll",
                    "tags": preset["tags"],
                    "duration": 7.0,
                    "source": "nano_banana",
                }
            )
            logger.info("Saved %s (7.0s)", out_mp4.name)
    _upsert_index(created)
    logger.info("Updated %s with %d b-roll clip(s).", INDEX_PATH, len(created))


def run_artist_remix_mode(artist_photo: Path, mood: str, out_dir: Path, count: int) -> None:
    """Generate mood-styled 9:16 photos of a Global Records artist for demo presentation (Art. 9.2)."""
    if not artist_photo.exists():
        raise FileNotFoundError(f"Artist photo not found: {artist_photo}")
    ref = Image.open(artist_photo).convert("RGB")
    out_dir.mkdir(parents=True, exist_ok=True)

    scenes = [
        ("neon_street", f"walking down a rainy neon-lit city street at night, cinematic cyan and magenta reflections, mood: {mood}"),
        ("car_window", f"inside a car at night looking out a rain-streaked window with warm city bokeh lights, mood: {mood}"),
        ("backstage_flash", f"candid 35mm direct-flash backstage music photo before a live show, raw authentic TikTok aesthetic, mood: {mood}"),
        ("sunset_rooftop", f"on a city rooftop at golden hour sunset with warm lens flare and film grain, mood: {mood}"),
        ("studio_glow", f"in a moody dark recording studio near a condenser mic with soft purple ambient lighting, mood: {mood}"),
    ]

    for slug, scene_desc in scenes[:count]:
        logger.info("Generating artist remix (%s) with Nano Banana 3...", slug)
        prompt = (
            "Preserve the EXACT facial identity and likeness of the music artist from the reference image. "
            f"Place them naturally in a vertical 9:16 authentic smartphone photograph {scene_desc}. "
            "Realistic candid photography, natural skin texture, no text, no watermark."
        )
        img = _generate_image(prompt, ref_image=ref)
        out_path = out_dir / f"artist_{slug}.jpg"
        img.save(out_path, quality=92)
        logger.info("Saved %s", out_path)


def run_animate_dir_mode(input_dir: Path, kind: str = "broll") -> None:
    """Animate locally generated Nano Banana 3 images (from Gemini app) into 9:16 MP4 clips."""
    if not input_dir.exists():
        raise FileNotFoundError(f"Input directory not found: {input_dir}")
    images = sorted(
        p for p in input_dir.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
    )
    if not images:
        logger.warning("No images found in %s", input_dir)
        return

    BROLL_DIR.mkdir(parents=True, exist_ok=True)
    created: list[dict] = []
    for img_path in images:
        cid = f"nb_{img_path.stem.lower().replace('-', '_').replace(' ', '_')}"
        out_mp4 = BROLL_DIR / f"{cid}.mp4"
        logger.info("Animating %s -> %s ...", img_path.name, out_mp4.name)
        _animate_single_image_to_mp4(img_path, out_mp4, duration=7.0)
        inferred_kind = "reaction" if "reaction" in cid else kind
        created.append(
            {
                "id": cid,
                "file": f"assets/broll/{out_mp4.name}",
                "kind": inferred_kind,
                "tags": ["reacție", "surpriză", "căști"] if inferred_kind == "reaction" else ["estetic", "vibe", "noapte"],
                "duration": 7.0,
                "source": "nano_banana",
            }
        )
    _upsert_index(created)
    logger.info("Animated & indexed %d Nano Banana clip(s) into %s", len(created), INDEX_PATH)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Nano Banana 3 visuals & MP4 clips for HookLab")
    parser.add_argument(
        "--mode",
        choices=["reaction", "broll", "artist-remix", "animate-dir"],
        default="reaction",
    )
    parser.add_argument("--count", type=int, default=3, help="Number of clips/images to generate")
    parser.add_argument("--artist-photo", type=Path, default=None, help="Path to Global Records artist photo (artist-remix mode)")
    parser.add_argument("--mood", type=str, default="melancolic, noapte neon, nostalgic", help="Song mood for artist-remix")
    parser.add_argument("--out-dir", type=Path, default=REPO_ROOT / "data" / "artist_remix", help="Output dir for artist-remix")
    parser.add_argument("--input-dir", type=Path, default=None, help="Folder of Nano Banana images for animate-dir mode")
    parser.add_argument("--kind", choices=["broll", "reaction"], default="broll", help="Default kind for animate-dir mode")
    args = parser.parse_args()

    if args.mode == "reaction":
        run_reaction_mode(args.count)
    elif args.mode == "broll":
        run_broll_mode(args.count)
    elif args.mode == "artist-remix":
        if not args.artist_photo:
            logger.error("--artist-photo is required for artist-remix mode")
            return 1
        run_artist_remix_mode(args.artist_photo, args.mood, args.out_dir, args.count)
    elif args.mode == "animate-dir":
        if not args.input_dir:
            logger.error("--input-dir is required for animate-dir mode")
            return 1
        run_animate_dir_mode(args.input_dir, kind=args.kind)
    return 0


if __name__ == "__main__":
    sys.exit(main())
