# P1 — Lead / Render (Claude Code)

Lipește prompt-urile de mai jos în Claude Code, din rădăcina repo-ului, **după startul oficial**. Fiecare bloc e o sesiune sau un pas.

## Pas 1 (H+0) — scaffold
```
Citește AGENTS.md, docs/PLAN.md, docs/CONTRACTS.md. Creează scheletul monorepo:
.gitignore (node_modules, .env, data/, __pycache__, out/), .env.example din CONTRACTS.md §5,
apps/api (Fastify + TypeScript, port 4000, CORS pentru localhost:3000, servire statică /files din data/ și assets/),
apps/render (proiect Remotion cu o compoziție goală 720x1280 30fps).
Fă ca toate rutele din CONTRACTS.md §2 să existe și să răspundă din contracts/fixtures/ (mod mock), ca P2 să poată lucra imediat.
Nu atinge apps/web și services/brain.
```

## Pas 2 (H+0:45–3) — stocare reală + proxy brain
```
Implementează în apps/api: POST /api/projects (multipart, salvează în data/{id}/song.mp3, photos/, project.json),
GET /api/projects(/:id), analyze → proxy la BRAIN_URL/analyze (fallback pe fixture dacă brain nu răspunde, cu warning în log),
concepts → proxy /concepts + atribuie id/project_id/wave, salvează în data/{id}/concepts.json,
PATCH concepts și lyrics. Persistență: fișiere JSON, scriere atomică.
```

## Pas 3 (H+1–5) — Remotion, primul template
```
În apps/render implementează compoziția `pov` conform RenderProps din CONTRACTS.md §4:
b-roll video full-bleed (concatenare dacă sunt mai multe), audio tăiat pe hook.start..hook.end cu fade in/out de 0.3s,
text overlay stil TikTok (font sans bold, contur negru, umbră, max 2 rânduri, poziția din style.text_position).
Scrie apps/api/src/render.ts care primește un Concept + Project, construiește RenderProps și randează cu @remotion/renderer
în data/{project}/clips/{clip}.mp4 + thumbnail jpg. Coadă in-process cu concurență RENDER_CONCURRENCY, status și progres în clips.json.
Leagă POST /render și GET /clips. Testează end-to-end cu fixture-ul + un mp3 real.
```
**→ H+5: INTEGRARE #1. Un clip real end-to-end.**

## Pas 4 (H+5–11) — restul template-urilor
```
Adaugă compozițiile lyric_slideshow (poze cu Ken Burns, schimbare pe beat folosind bpm, versuri karaoke cu cuvântul curent evidențiat din words[]),
meme_text (fundal alb/negru după theme, text mare sus, b-roll în cutie dedesubt, stilul meme-urilor TikTok),
reaction_split (sus poza/clipul artistului, jos reaction_face, overlay text sus).
Fiecare trebuie să arate nativ TikTok, nu „template corporatist”. Randează câte unul din fiecare și verifică vizual.
Adaugă GET /zip (archiver) și PUT /clips/:id/metrics, POST /next-wave → proxy brain.
```
**→ H+11: INTEGRARE #2. 10+ clipuri dintr-o piesă reală.**

## Pas 5 (H+15–19) — seed demo
```
Scrie un script scripts/seed-demo.ts care procesează 2 piese din data/seed/, generează 15 concepte fiecare și randează tot,
ca demo-ul să aibă galeria plină chiar dacă render-ul live e lent. Verifică fluxul complet din UI.
```
