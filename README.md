# HookLab — Hackstage 2026 · Track 5 (Content & Production)

Urci o piesă și primești în 2 minute zeci de clipuri UGC gata de TikTok/Reels. HookLab învață din views ce merge și generează valul următor.

## Beach, Please! Quests: demo într-o comandă

```powershell
cd apps/api
npm install
npm run demo -- --reset --sim
```

Pornește brain (:8000), API (:4000) și aplicația de jucător (:3000), apoi afișează adresele pentru telefoane și ecranele de operare.
Planul e în `docs/QUESTS_PLAN.md`, iar contractele în `docs/QUESTS_CONTRACTS.md`.

## Start rapid pentru echipă
1. Citește [docs/PLAN.md](docs/PLAN.md): ce construim, MVP, timeline, demo.
2. Citește [docs/TEAM.md](docs/TEAM.md): cine ce face.
3. Citește [docs/CONTRACTS.md](docs/CONTRACTS.md): API și tipuri (fixe).
4. Deschide prompt-ul tău:
   - P1 (Claude Code): [prompts/P1-claude-code.md](prompts/P1-claude-code.md)
   - P2 (Claude Pro): [prompts/P2-claude-pro.md](prompts/P2-claude-pro.md)
   - P3 (Gemini Pro): [prompts/P3-gemini-pro.md](prompts/P3-gemini-pro.md)
5. Bifează checklist-ul din PLAN.md §8 **înainte de start**.

> Codul se scrie doar după startul oficial. Până atunci repo-ul conține doar planuri, contracte și fixture-uri.

## Rulare
Cerințe: Node 20+ (testat pe 24), npm 11. Copiază `.env.example` în `.env` la rădăcină.

```powershell
# API (P1) -> http://localhost:4000  (API_MOCK=1: toate rutele răspund din contracts/fixtures)
cd apps/api; npm install; npm run dev

# Render (P1) -> preview Remotion
cd apps/render; npm install; npm run studio   # sau: npm run still

# Web (P2)   -> http://localhost:3000   (de adăugat în apps/web)
# Brain (P3) -> http://localhost:8000   (de adăugat în services/brain)
```

La primul `npm install` în `apps/render`, npm 11 poate cere aprobarea scriptului lui esbuild: `npm install-scripts approve esbuild`.

## Seed pentru demo
Pre-procesează piesele de demo, ca galeria să fie plină chiar dacă randarea live e lentă.

1. Pune fiecare piesă într-un folder `data/seed/<slug>/`:
   - `song.mp3` (sau .wav/.m4a)
   - poze/clipuri cu artistul (`*.jpg`, `*.png`, `*.mp4`, orice nume)
   - opțional `meta.json`: `{"title": "Piesa", "artist": "Artist"}`
   - opțional `lyrics.txt`
2. Pornește API-ul cu `API_MOCK=0` (și brain-ul, pentru analiză reală).
3. Rulează:
```powershell
cd apps/api; npm run seed                     # 15 concepte pe piesă
cd apps/api; npm run seed -- --n 20 --only piesa-mea --force
```
Piesele deja procesate sunt sărite; `--force` le reface.
