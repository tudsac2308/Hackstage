# P2 — Frontend (Claude Pro → Claude Code)

**Ai limite Pro.** Ca să-ți ajungă 24h:
- Folosește **Sonnet** (`/model sonnet`), nu Opus.
- O sesiune = un ecran. La final dai `/clear` și începi următorul.
- Dă-i mereu fișierul de contract + fixture-ul exact, nu-l lăsa să exploreze tot repo-ul.
- Dacă te lovești de limită: continui cu Gemini CLI (cere-i lui P3 acces), cu același prompt.

Lucrezi în `apps/web/`, cu `NEXT_PUBLIC_MOCK=1` până la H+5 (datele vin din `contracts/fixtures/`).

## Sesiunea 1 (H+0–1) — scaffold
```
Citește AGENTS.md și docs/CONTRACTS.md. În apps/web creează un proiect Next.js (App Router, TypeScript, Tailwind, shadcn/ui).
Scrie lib/api.ts: client tipat pentru toate rutele din CONTRACTS.md §2, cu tipurile copiate în lib/types.ts.
Dacă NEXT_PUBLIC_MOCK=1, funcțiile întorc datele din contracts/fixtures/*.json (import direct), cu un delay de 300ms.
Layout: dark, accent neon (magenta/cyan, stil TikTok), sidebar cu proiecte, font mare (va fi pe proiector).
Nu atinge alte directoare.
```

## Sesiunea 2 (H+1–2:30) — Upload + Proiect
```
Pagina / : listă proiecte + buton „Proiect nou”. Pagina /new : drag & drop pentru audio și poze, câmpuri titlu/artist/versuri opționale, submit → createProject → analyze → redirect /p/[id].
Pagina /p/[id] : header cu artist/titlu/BPM/mood, forma de undă din analysis.waveform (wavesurfer.js cu audio_url, sau bare SVG dacă e mai simplu)
cu hook-urile evidențiate și etichetate, click pe hook = play pe interval. Versurile sunt editabile inline, cu salvare prin PATCH lyrics.
```

## Sesiunea 3 (H+2:30–5) — Concepte + Galerie
```
Pe /p/[id] adaugă: selector număr concepte (10/20/30) + formate (checkbox-uri) + hook-uri, buton „Generează concepte”.
Carduri concept: badge format, hook, overlay_text editabil, caption, hashtag-uri, rationale în gri; checkbox selectare; „Randează selecția”.
Tab Galerie: grid 9:16 cu Clip-uri, polling la 2s cât timp există clipuri queued/rendering, bară de progres, video play pe hover,
butoane copy caption (+ hashtag-uri) și download, plus „Descarcă tot (ZIP)”. Animație când un clip devine „done” (efect wow la demo).
```
**→ H+5: INTEGRARE #1. Schimbi pe `NEXT_PUBLIC_MOCK=0` și testezi cu API-ul lui P1.**

## Sesiunea 4 (H+5–9) — Metrici + Next wave
```
Tab Performanță: tabel clipuri cu input views/likes/shares/comments/avg_watch_pct → PUT metrics.
Grafic (recharts) views medii per format și per hook, cel mai bun evidențiat.
Buton „Generează valul următor” → POST next-wave: afișează insight.summary într-un card mare, câștigătorii marcați cu 🏆,
conceptele noi apar cu badge „Val 2”.
```

## Sesiunea 5 (H+9–15) — polish demo
```
Empty states, loading skeletons, erori prietenoase în română. Pagina trebuie să arate impecabil la 1920x1080 pe proiector.
Adaugă un ecran „Mod demo” (/p/[id]/demo): galeria pe tot ecranul, clipurile pornesc automat unul după altul.
```
