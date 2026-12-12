# HookLab — context pentru agenți AI (Claude Code, Gemini CLI)

HookLab generează automat clipuri UGC verticale (TikTok/Reels) pentru o piesă: detectează hook-ul, generează concepte cu LLM, randează cu Remotion, apoi învață din metrici și produce valul următor. Proiect de hackathon, 24h: viteza și un demo care merge contează mai mult decât arhitectura perfectă.

## Documente obligatorii
- `docs/PLAN.md`: produs, scope MVP vs. stretch, timeline.
- `docs/CONTRACTS.md`: tipuri + API. **Sursa de adevăr. Nu schimba contractele fără acordul P1.**
- `docs/TEAM.md`: cine deține ce director.
- `contracts/fixtures/*.json`: date mock, valide conform contractelor.
- Quests (proiectul actual): `docs/QUESTS_PLAN.md`, `docs/QUESTS_CONTRACTS.md`; predarea P1: `docs/HANDOFF_P1.md`.

## Structură și owneri
| Director | Owner | Stack | Port |
|---|---|---|---|
| `apps/api/`, `apps/render/` | P1 | Node 20 + TypeScript, Fastify, Remotion | 4000 |
| `apps/web/` | P2 | Next.js (App Router), Tailwind, shadcn/ui | 3000 |
| `services/brain/` | P3 | Python 3.11, FastAPI, librosa, google-genai | 8000 |
| `assets/broll/` | P3 | clipuri MP4 9:16 + `index.json` | — |
| `data/` | runtime | nu intră în Git | — |

## Reguli
- Lucrează **doar în directorul owner-ului tău**. Dacă ai nevoie de o schimbare în altă parte, scrie ce și de ce, ca om să o transmită.
- Implementează exact contractele. Câmpuri lipsă → folosește valorile din fixture-uri.
- Secrete doar din `.env`. Nu scrie chei în cod sau în fișiere comise.
- Preferă soluția simplă care merge acum: fără DB, fără cozi, fără autentificare.
- Texte vizibile utilizatorului: în română. Cod și comentarii: în engleză.
- Clipuri: 720×1280, 30fps, MP4 H.264 + AAC, durata = hook (7–15s).
- După fiecare pas: rulează local și verifică pe date reale sau pe fixture-uri, înainte de commit.
- Commit-uri mici, des, pe branch `pN/<feature>`.
