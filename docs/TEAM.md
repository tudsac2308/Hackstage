# Împărțirea echipei

Trei oameni, trei directoare, trei owneri. Nimeni nu editează directorul altcuiva fără să-i spună pe chat.

| | P1 — Lead / Render | P2 — Frontend | P3 — AI / Content |
|---|---|---|---|
| **Tool AI** | Claude Code (planul mare) | Claude Pro (Claude Code cu limite Pro, Sonnet) | Gemini Pro (Gemini CLI + Veo + Nano Banana + AI Studio) |
| **Director** | `apps/api/` + `apps/render/` | `apps/web/` | `services/brain/` + `assets/` |
| **Stack** | Node 20, TypeScript, Fastify/Express, Remotion | Next.js, Tailwind, shadcn/ui | Python 3.11, FastAPI, librosa, google-genai SDK |
| **Port local** | 4000 | 3000 | 8000 |
| **Prompt kickoff** | `prompts/P1-claude-code.md` | `prompts/P2-claude-pro.md` | `prompts/P3-gemini-pro.md` |

## De ce așa

- **P1 are Claude Code cu limite mari**: ia partea cea mai grea și mai riscantă (render video Remotion + orchestrare) și integrarea. E și owner-ul repo-ului și arbitrul contractelor.
- **P2 are Claude Pro, deci limite mai mici**: ia UI-ul. E bine delimitat, merge 100% pe fixture-uri și se face în sesiuni scurte. Folosește Sonnet, nu Opus, ca să nu termine limita până dimineață.
- **P3 are Gemini Pro**: ia tot ce e Google: Gemini API (gratuit din AI Studio) pentru analiză audio și concepte, Veo/Nano Banana pentru biblioteca de b-roll și fețe de reacție, Gemini CLI pentru codul Python. Mai face și testul real pe TikTok și slide-urile de pitch.

## Responsabilități detaliate

### P1 — Lead / Render (`apps/api`, `apps/render`)
1. Repo, `.gitignore`, `.env.example`, README de rulare (H+0).
2. API-ul public din `docs/CONTRACTS.md`, stocare pe disc în `data/`, servire statică `/files/...`.
3. Proxy către brain (`/analyze`, `/concepts`, `/next-wave`); cât timp brain nu e gata, servește fixture-urile din `contracts/fixtures/`.
4. Remotion: cele 4 compoziții (`pov`, `lyric_slideshow`, `meme_text`, `reaction_split`), 720×1280, 30fps, audio tăiat pe hook.
5. Render batch cu concurență 2–4, status per clip, ZIP.
6. Integrările de la H+5 și H+11, plus seed-ul pentru demo.

### P2 — Frontend (`apps/web`)
1. Pagina **Upload**: drag & drop piesă + poze, buton „Analizează”.
2. Pagina **Proiect**: forma de undă cu hook-urile marcate (wavesurfer.js), versuri editabile, alegere număr de concepte și formate.
3. **Concepte**: carduri editabile (text overlay, caption), buton „Randează tot”.
4. **Galerie**: grid 9:16, play pe hover, status render, copy caption, download, ZIP.
5. **Metrici**: input views/likes/shares per clip, grafic per format/hook, buton „Next wave”.
6. Look TikTok-native (dark, accente neon), demo-ready pe proiector (font mare).
7. Totul pe `NEXT_PUBLIC_API_URL`; cu `NEXT_PUBLIC_MOCK=1` citește din `contracts/fixtures/`.

### P3 — AI / Content (`services/brain`, `assets`)
1. **H+0–2, în paralel cu codul**: generează biblioteca de b-roll (30–50 clipuri verticale de 5–8s: oraș noaptea, mașină, petrecere, dormitor, mare, ploaie etc.) cu Veo, completată de Pexels; 10–20 fețe de reacție (Nano Banana / Veo). Le salvează în `assets/broll/` + `assets/broll/index.json` cu tag-uri.
2. `POST /analyze`: librosa (BPM, energie, refren prin self-similarity) + Gemini (versuri cu timestamp, mood, teme) → `SongAnalysis`.
3. `POST /concepts`: Gemini cu JSON schema strictă → `Concept[]`, b-roll ales din `index.json`.
4. `POST /next-wave`: primește conceptele + metricile, întoarce analiza câștigătorilor + concepte noi.
5. **H+11**: postează 3–5 clipuri pe contul TikTok de test, notează views la H+15 și H+19.
6. **H+19**: 5 slide-uri de pitch (Google Slides / Canva) + înregistrează video-ul de backup.

## Reguli de lucru

- **Git**: `main` protejat prin convenție. Fiecare lucrează pe branch-ul lui (`p1/...`, `p2/...`, `p3/...`) și face merge des (minim la fiecare 2h). Doar P1 rezolvă conflictele în `contracts/`.
- **Contractele sunt fixe.** Orice schimbare în `docs/CONTRACTS.md` sau `contracts/fixtures/` se anunță pe chat și o face P1.
- **Secrete**: chei doar în `.env` (în `.gitignore`). Nu le dăm în chat public sau în prompt-uri lipite pe Discord.
- **Sync-uri** (max 10–15 min, în picioare): H+0, H+5, H+11, H+15, H+19.
- **Somn pe ture** între H+11 și H+15: nu dorm doi deodată, P1 ultimul.
- **Blocat >30 min?** Spui pe chat. Tăiem sau schimbăm abordarea, nu ne încăpățânăm.

## Fișiere de context pentru AI

- `AGENTS.md`: contextul comun al proiectului (stack, porturi, reguli).
- `CLAUDE.md` și `GEMINI.md` doar importă `AGENTS.md`, ca Claude Code și Gemini CLI să-l încarce automat.
