# P3 — AI / Content (Gemini Pro)

Ai trei unelte:
- **Gemini CLI** (în terminal, din rădăcina repo-ului; citește automat `GEMINI.md`): pentru cod.
- **Gemini app** (Veo + Nano Banana): pentru biblioteca de b-roll și fețele de reacție.
- **Google AI Studio**: pentru cheia `GEMINI_API_KEY` (gratuită) și testarea rapidă a prompt-urilor.

## H+0 — înainte de cod (15 min)
1. Generezi cheia Gemini API în AI Studio. O trimiți **privat** lui P1 și P2 (nu în canal public).
2. Pornești generarea de b-roll în Gemini app (merge în fundal cât scrii cod).

## B-roll (H+0–3, în paralel)
Ținta: 30–50 clipuri verticale 9:16, 5–8s, fără text și fără fețe recognoscibile (în afară de reacții).
Prompt-uri de pornire pentru Veo (variază-le):
- `Vertical 9:16 handheld phone footage, city street at night with neon lights, slow walk, cinematic, no text`
- `Vertical 9:16 POV from passenger seat, rain on car window at night, city lights bokeh, no text`
- `Vertical 9:16 summer beach at sunset, friends silhouettes laughing, golden hour, phone footage feel`
- `Vertical 9:16 dark bedroom, phone screen glowing on bed, lonely late night mood, no text`
- `Vertical 9:16 house party, colorful lights, people dancing blurred, phone footage`
- `Vertical 9:16 young person with headphones reacting in shock to music, mouth open, ring light, TikTok style`
Completezi cu Pexels (cheie gratuită, căutare „vertical”). Salvezi în `assets/broll/` și scrii `assets/broll/index.json` conform `BrollItem` (vezi `contracts/fixtures/broll-index.json`). Tag-urile în română, pe mood/temă.

## Gemini CLI — Pas 1 (H+0:30–2) — schelet brain
```
Citește AGENTS.md și docs/CONTRACTS.md. În services/brain creează un serviciu FastAPI (Python 3.11, port 8000)
cu requirements.txt (fastapi, uvicorn, librosa, numpy, soundfile, google-genai, pydantic, python-dotenv).
Modele Pydantic exact după tipurile din CONTRACTS.md §1. Rutele din §3; la început întorc fixture-urile din contracts/fixtures/.
GET /broll citește assets/broll/index.json. Nu atinge alte directoare.
```

## Pas 2 (H+2–5) — /analyze
```
Implementează POST /analyze:
1) librosa: duration, bpm (beat_track), waveform (200 valori RMS normalizate 0..1),
   candidați de hook = segmente de 7–15s cu energie mare și repetiție mare (self-similarity pe chroma; refrenul se repetă), top 5.
2) Gemini (model Flash, cel mai nou disponibil în AI Studio), cu fișierul audio încărcat + lyrics_text dacă există:
   cere JSON strict (response_schema) cu lyrics [{start,end,text,words[]}], mood[], themes[], language,
   și pentru fiecare candidat de hook: label + lyrics + scor 0..1 de „catchiness”.
3) Combină scorul: 0.5 librosa + 0.5 Gemini; întoarce top 3 hook-uri. Dacă Gemini pică, întoarce măcar analiza librosa.
Testează pe o piesă reală și verifică manual că hook-ul #1 chiar e refrenul.
```

## Pas 3 (H+5–8) — /concepts
```
Implementează POST /concepts cu Gemini, JSON strict conform Concept (fără id/project_id).
Prompt de sistem: ești un strateg TikTok care face UGC pentru muzică românească; conceptele trebuie să pară postate de oameni reali,
nu de label; text scurt, relatabil, în română naturală/slang de Gen Z, fără clișee corporatiste; fiecare concept folosește versurile, mood-ul și temele piesei.
Dă-i lista de formate cu descriere + 2 exemple bune pentru fiecare (few-shot), lista de b-roll din index.json (id + tag-uri),
și cere diversitate (unghiuri diferite, nu 30 de variații ale aceleiași glume). Validează ID-urile de b-roll; dacă unul nu există, alege după tag-uri.
```

## Pas 4 (H+8–11) — /next-wave
```
Implementează POST /next-wave: calculează scor per clip (views normalizate + 2×shares + avg_watch_pct), agregă per format și per hook,
trimite rezultatul la Gemini și cere WaveInsight (summary în română, 2–3 propoziții) + n concepte noi, wave = max(wave)+1,
care exploatează formatul și hook-ul câștigător, cu unghiuri noi.
```

## H+11 — test real pe TikTok
Iei 3–5 clipuri de la integrarea #2 și le postezi pe contul de test (formate diferite, ore apropiate). Notezi views/likes/shares la H+15 și H+19, apoi le introduci în tab-ul Performanță. **Asta e dovada din demo.**

## H+19 — pitch
5 slide-uri (Google Slides sau Canva): problemă → demo → dovadă (views reale) → business (cost/clip, timp economisit) → echipă/ask. Înregistrezi și video-ul de backup al demo-ului (OBS sau Win+G).
