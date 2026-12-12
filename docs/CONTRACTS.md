# Contracte (fixe — schimbă doar P1, cu anunț pe chat)

Toate răspunsurile sunt JSON. Timpii sunt în **secunde (float)**. ID-urile sunt string-uri scurte (`nanoid`/`uuid4().hex[:8]`).
Fixture-uri pentru fiecare tip sunt în `contracts/fixtures/`.

## 1. Tipuri

```ts
type Format = "pov" | "lyric_slideshow" | "meme_text" | "reaction_split";

interface Project {
  id: string;
  title: string;                 // ex. "Artist – Piesă"
  artist: string;
  created_at: string;            // ISO
  audio_url: string;             // /files/{id}/song.mp3
  photos: string[];              // /files/{id}/photos/1.jpg
  status: "uploaded" | "analyzing" | "analyzed" | "error";
  analysis?: SongAnalysis;
}

interface SongAnalysis {
  duration: number;
  bpm: number;
  mood: string[];                // ["melancolic", "nostalgic"]
  themes: string[];              // ["dragoste pierdută", "vară"]
  language: string;              // "ro"
  waveform: number[];            // ~200 valori 0..1, pentru UI
  lyrics: LyricLine[];
  hooks: Hook[];                 // sortate desc după score, max 3
}

interface LyricLine {
  start: number;
  end: number;
  text: string;
  words?: { start: number; end: number; text: string }[];  // pentru karaoke
}

interface Hook {
  id: string;                    // "h1"
  start: number;
  end: number;                   // 7–15s după start
  score: number;                 // 0..1
  label: string;                 // "refren", "drop", "intro vocal"
  lyrics: string;                // versurile din interval
}

interface Concept {
  id: string;
  project_id: string;
  wave: number;                  // 1 = primul val, 2 = next wave...
  format: Format;
  hook_id: string;
  overlay_text: string[];        // 1–3 rânduri, max ~60 caractere fiecare
  caption: string;               // caption TikTok, cu emoji
  hashtags: string[];            // fără "#"
  broll: string[];               // ID-uri din assets/broll/index.json (pov, meme_text)
  reaction_face?: string;        // ID din assets/broll/index.json (reaction_split)
  style: { font: "tiktok" | "serif" | "handwritten"; text_position: "top" | "center" | "bottom"; theme: "dark" | "light" };
  rationale: string;             // de ce ar merge (1 propoziție) — apare în UI
}

interface Clip {
  id: string;
  concept_id: string;
  project_id: string;
  status: "queued" | "rendering" | "done" | "error";
  progress: number;              // 0..1
  video_url?: string;            // /files/{project_id}/clips/{id}.mp4
  thumb_url?: string;
  error?: string;
  metrics?: Metrics;
}

interface Metrics {
  views: number;
  likes: number;
  shares: number;
  comments: number;
  avg_watch_pct?: number;        // 0..1
  updated_at: string;
}

interface WaveInsight {
  winners: { concept_id: string; why: string }[];
  best_format: Format;
  best_hook_id: string;
  summary: string;               // 2–3 propoziții, în română
}

interface BrollItem {           // assets/broll/index.json
  id: string;
  file: string;                  // assets/broll/city_night_01.mp4
  kind: "broll" | "reaction";
  tags: string[];
  duration: number;
  source: "veo" | "pexels" | "nano_banana" | "other";
}
```

## 2. API public — `apps/api` (port 4000), consumat de `apps/web`

| Metodă | Ruta | Body | Răspuns |
|---|---|---|---|
| POST | `/api/projects` | multipart: `audio`, `photos[]`, `title`, `artist`, `lyrics?` | `Project` |
| GET | `/api/projects` | — | `Project[]` |
| GET | `/api/projects/:id` | — | `Project` |
| POST | `/api/projects/:id/analyze` | — | `Project` (cu `analysis`) |
| PATCH | `/api/projects/:id/lyrics` | `{ lyrics: LyricLine[] }` | `Project` |
| POST | `/api/projects/:id/concepts` | `{ n: number, formats?: Format[], hook_ids?: string[] }` | `Concept[]` |
| GET | `/api/projects/:id/concepts` | — | `Concept[]` |
| PATCH | `/api/concepts/:id` | `Partial<Concept>` | `Concept` |
| POST | `/api/projects/:id/render` | `{ concept_ids: string[] }` | `Clip[]` (status `queued`) |
| GET | `/api/projects/:id/clips` | — | `Clip[]` (UI face polling la 2s) |
| GET | `/api/projects/:id/zip` | — | `application/zip` |
| PUT | `/api/clips/:id/metrics` | `Metrics` (fără `updated_at`) | `Clip` |
| POST | `/api/projects/:id/next-wave` | `{ n: number }` | `{ insight: WaveInsight, concepts: Concept[] }` |
| GET | `/files/*` | — | fișiere statice din `data/` și `assets/` |

Erori: `{ "error": "mesaj" }` cu status 4xx/5xx.
CORS deschis pentru `http://localhost:3000`.

## 3. API intern — `services/brain` (port 8000), consumat doar de `apps/api`

| Metodă | Ruta | Body | Răspuns |
|---|---|---|---|
| GET | `/health` | — | `{ "ok": true }` |
| POST | `/analyze` | `{ audio_path: string, lyrics_text?: string }` (cale absolută pe disc) | `SongAnalysis` |
| POST | `/concepts` | `{ project: Project, n: number, formats?: Format[], hook_ids?: string[] }` | `Concept[]` (fără `id`, `project_id`; le pune api) |
| POST | `/next-wave` | `{ project: Project, concepts: Concept[], clips: Clip[], n: number }` | `{ insight: WaveInsight, concepts: Concept[] }` |
| GET | `/broll` | — | `BrollItem[]` |

Toate rulează pe același laptop la demo, deci căile pe disc sunt partajate (`HOOKLAB_DATA_DIR`).

## 4. Props Remotion — `apps/render`

Fiecare compoziție primește:

```ts
interface RenderProps {
  format: Format;
  audio_src: string;             // URL/cale către song.mp3
  hook: { start: number; end: number };
  overlay_text: string[];
  lyrics: LyricLine[];           // deja filtrate pe interval, timpi relativi la hook.start
  photos: string[];              // lyric_slideshow, reaction_split
  broll: string[];               // căi fișiere
  reaction_face?: string;
  bpm?: number;                  // din analysis.bpm; tăieturi pe beat
  style: Concept["style"];
}
// Compoziție: 720x1280, 30fps, durata = (hook.end - hook.start) * 30 cadre
```

## 5. Variabile de mediu (`.env.example` la rădăcină)

```
GEMINI_API_KEY=
PEXELS_API_KEY=
ANTHROPIC_API_KEY=            # opțional
HOOKLAB_DATA_DIR=./data
BRAIN_URL=http://localhost:8000
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_MOCK=0
RENDER_CONCURRENCY=2
```
