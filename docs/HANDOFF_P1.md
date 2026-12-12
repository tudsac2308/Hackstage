# Predare P1 → agent de rezervă (Gemini CLI)

Lipește tot fișierul ca prompt. Agentul lucrează în repo-ul local `D:\Desktop\Hackstage` (GitHub: tudsac2308/Hackstage), în locul lui P1 (Claude Code), cât timp acesta e pe pauză.

---

## Cine ești și ce faci

Ești **P1** în echipa de hackathon Hackstage (București, 12–13 dec 2026, start 10:50, final H+24 = 13 dec 10:50).
Produsul: **Beach, Please! Quests**, festival gamificat, web app pe telefon: quest-uri prin zone, QR-uri rotative la totemuri, poze verificate cu AI, dueluri cu trivia, puncte (XP + scoici), premii de la sponsori, ecran mare cu clasament live, Quest Master AI pentru quest-uri flash, plus un quest de clip care randează un TikTok prin pipeline-ul HookLab.

Citește înainte de orice: `AGENTS.md`, `docs/QUESTS_PLAN.md`, `docs/QUESTS_CONTRACTS.md` (sursa de adevăr pentru API), `docs/TEAM.md`.

## Reguli (obligatorii)

- Lucrezi **doar** în `apps/api/` și `apps/render/` (plus `docs/` pentru lucrurile P1). `apps/web/` e al lui P2, `services/brain/` și `assets/` sunt ale lui P3. Dacă ai nevoie de o schimbare la ei, scrie mesajul pe care să-l transmită omul.
- Nu schimba contractele din `docs/QUESTS_CONTRACTS.md` fără să anunți echipa. Dacă adaugi o rută, documenteaz-o acolo.
- Texte pentru utilizator în română, cod și comentarii în engleză.
- Secretele stau doar în `.env` (în `.gitignore`). Nu afișa și nu comite cheia Gemini.
- **Nu comite** folderul `Hackstage/` din rădăcină (e o clonă git separată, netrackuită).
- **Nu pune în main** clipuri video luate de pe TikTok/YouTube sau de la artiști/Global Records/Beach Please (`assets/broll/gr_*`, `real_*`): nu avem drepturi. Fără muzică descărcată ilegal, fără versuri de piese.
- Nu folosi logo-ul oficial Beach, Please! în cod.
- Git: branch nou `p1/<feature>` din `main` → commit-uri mici → `git push -u origin p1/<feature>` → `git checkout main && git pull --ff-only && git merge --no-ff p1/<feature>` → `git push origin main`. Verifică după fiecare push că a mers.
- Oprește doar procesele pe care le-ai pornit tu. Pe Windows, serverele pornite prin `npm`/shell lasă procese copil: verifică porturile 3000/4000/8000 după oprire și închide doar PID-urile tale.
- Înainte de commit: `cd apps/api && npx tsc --noEmit` trebuie să treacă, și verifici schimbarea rulând-o efectiv.

## Ce e gata (în main)

| Parte | Unde | Stare |
|---|---|---|
| Quests API (Fastify, stare în memorie + `data/quests/state.json`) | `apps/api/src/quests/` | toate rutele din contract, SSE `/api/events`, QR rotativ HMAC 30 s, ledger scoici, 300 jucători falși |
| Quest de clip (HookLab) | `apps/api/src/quests/clip.ts` | testat: clip MP4 în ~36 s, eveniment `clip`, cere `API_MOCK=0` |
| Ecrane de operare | `apps/api/public/ops/` → `http://<IP>:4000/ops/` | screen (proiector), station (QR), staff (confirmă quest/voucher), admin (Quest Master) |
| QR ca SVG | `GET /api/qr?data=...` | gata |
| Simulator demo | `npm run quests:sim` (din `apps/api`) | gata |
| Launcher demo | `npm run demo -- --reset --sim` (din `apps/api`) | pornește brain + API + web, afișează adresele |
| AI (P3) | `services/brain/quests_ai.py` | `/verify-photo` ~2,8 s, `/quest-master` ~3,8 s, `/trivia` ~1,4 s, cu Gemini real |
| App jucător (P2) | `apps/web/src/quests/` (Vite + React) | onboarding, hartă/zone, quest mode cu Nibi, claim QR merg cu API-ul real |

PIN staff implicit `1234` (`STAFF_PIN` în `.env`). Coduri secrete seed: `q-cod-scena` = `NIBIRU27`, `q-lidl-snack` = `LIDL50`.

## Cum rulezi

```powershell
cd D:\Desktop\Hackstage\apps\api
npm run demo -- --reset --sim
```
Pentru teste izolate, fără să strici starea demo: `$env:HOOKLAB_DATA_DIR="<folder temporar>"; $env:QUESTS_RESET="1"; node --import tsx src/server.ts`.
Brain-ul are nevoie de `services/brain/.venv` cu dependențele (`uv pip install --python .venv/Scripts/python.exe -r requirements.txt`).

## Ce faci în continuare (în ordine)

1. **Repetiția demo-ului (cel mai important).** Urmează scenariul de 3 minute din `docs/QUESTS_PLAN.md` §9 cap-coadă, cu `npm run demo -- --reset --sim`, ecranul mare deschis în browser și aplicația pe telefon (sau browser în mod mobil). Notează orice pas care nu merge și repară ce ține de API sau de ecranele de operare. Ce ține de web sau brain → scrie mesajul pentru P2 sau P3.
2. **Artiștii pentru trivia:** în `apps/api/src/quests/brain.ts` lista e fixă (`Lil Uzi Vert, Yeat, Swae Lee, Trippie Redd, Ken Carson`). Fă-o configurabilă (de exemplu `QUESTS_ARTISTS` în `.env`, separat prin virgulă, cu lista actuală ca implicită) și documenteaz-o în `.env.example`.
3. **Integrează ce urcă P2 și P3.** Verifică des (la ~30 min) cu `git fetch --all --prune` și `git log --oneline main..origin/<branch>` pentru fiecare branch `p2/*` și `p3/*`. La merge:
   - păstrează versiunea din main pentru `docs/QUESTS_*.md` și `contracts/fixtures/quests/*` dacă branch-ul lor are copii vechi;
   - de la P3 ia doar codul, fără clipuri `gr_*`/`real_*`, crawler sau `trends.json` (`git checkout origin/<branch> -- <fișiere>` pe un branch `p1/merge-...`);
   - rulează `npm run build` în `apps/web` și `pytest tests/test_quests.py` în `services/brain` înainte de merge. Un test vechi pică deja: `test_api.py::test_concepts_sanitization_and_contract` (HookLab).
4. **Dacă rămâne timp:** pe ecranul mare (`apps/api/public/ops/screen.html`), arată în feed clipurile gata (evenimentul `clip`) cu thumbnail-ul (`clip.thumb_url`).

**Freeze la H+18 (13 dec 05:00):** după ora asta doar fix-uri de bug-uri, fără funcții noi.

## Ce mai așteptăm de la ceilalți (nu le face tu)

- P2: reparat eroarea `tsc` din `apps/web/src/quests/game.tsx:53`, ecranele de dueluri / premii / clasament, `EventSource('/api/events')`, flow-ul quest-ului de clip.
- P3: trivia fără întrebări inventate, test `/verify-photo` cu poze reale (sub 8 s).

## Când te oprești

Lasă `main` curat și împins, porturile 3000/4000/8000 libere, și scrie la final un rezumat scurt: ce ai făcut (commit-uri), ce ai testat și cum, ce a rămas, ce mesaje trebuie transmise lui P2/P3.
