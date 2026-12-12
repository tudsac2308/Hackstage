# HookLab — plan de atac (Hackstage, Track 5 + Jackpot)

> Regulă hackathon: ideea, research-ul și planul pot fi gata dinainte. **Codul se scrie doar după start.** Folderul ăsta conține doar planuri, contracte și date mock.

## 1. Ce construim (pitch într-o frază)

**HookLab: urci o piesă, primești 30 de clipuri UGC gata de postat pe TikTok/Reels (concepte în secunde, clipuri în minute), iar HookLab învață din views ce merge și generează valul următor.**

Atacă direct „Jackpot”-ul organizatorilor: *UGC-style videos for artists and their songs, made automatically for TikTok and Instagram.*

Diferențiere față de Freebeat / Cliptalk / Neural Frames (care fac clipuri *estetice* dintr-o piesă):
1. **UGC nativ**, nu music video: formate care arată ca postări de oameni reali (POV, meme text, lyric slideshow, reacție).
2. **Volum**: zeci de variante, nu un clip perfect.
3. **Buclă de învățare**: metrici → ce hook/format a prins → valul următor (playbook-ul Bible Chat, aplicat pe muzică).
4. **Română nativ**: versuri, slang, caption-uri locale.
5. **Nivel de label**: un dashboard pentru tot catalogul, nu un tool pentru o piesă.

## 2. Flow utilizator (ce arătăm în demo)

1. **Upload**: piesă (mp3/wav) + 3–10 poze/clipuri cu artistul + (opțional) versuri.
2. **Analiză (≈20s)**: detectăm BPM, structura, top 3 hook-uri de 7–15s, versuri cu timestamp.
3. **Concepte (≈10s)**: LLM generează N concepte UGC (format + text overlay + caption + hashtag-uri + b-roll).
4. **Render (~25s/clip pe laptop, 2 în paralel)**: Remotion randează 9:16 MP4 pentru fiecare concept.
5. **Galerie**: grid cu toate clipurile, play inline, download individual / ZIP, caption copiabil, oră recomandată de postare.
6. **Metrici + valul următor**: introduci views/likes per clip (manual sau CSV); HookLab arată ce format/hook câștigă și generează valul 2 doar din variantele câștigătoare.

## 3. Scope

### MVP (TREBUIE să meargă la demo)
- Upload + analiză hook (1 piesă, end-to-end).
- 4 template-uri UGC în Remotion:
  1. **POV text overlay** (`pov`): b-roll + „POV: …” + hook audio.
  2. **Lyric slideshow** (`lyric_slideshow`): pozele artistului cu Ken Burns + versuri sincronizate, cuvânt cu cuvânt.
  3. **Meme text** (`meme_text`): „tag someone who…”, „song that describes…”, „me when…”.
  4. **Split reacție** (`reaction_split`): sus clipul/poza artistului, jos fața care reacționează (stock sau generat).
- Generare de concepte cu LLM (JSON strict).
- Render batch (≥10 clipuri) + galerie + download.
- Metrici manuale + „Next wave”.

### Stretch (doar dacă MVP e gata la H+14)
- Template 5–6: green-screen meme, „rating songs”/listă.
- Trend radar: listă de formate în trend (curatată manual + LLM) mapată pe piesă.
- Avatar/lip-sync AI (HeyGen/Hedra) pentru clipuri de tip „talking head”.
- Import CSV de metrici din TikTok Studio.
- Mod catalog: mai multe piese, recomandare „ce piesă împingem azi”.

### NU facem
- Login, conturi, plăți, multi-tenant.
- Postare automată pe TikTok (API-ul cere aprobare; nu e fezabil în 24h).
- Video-gen AI live în timpul demo-ului (e lent și scump; pregătim biblioteca de b-roll în primele ore).

## 4. Arhitectură

```
 [apps/web]  Next.js dashboard (P2)
      │  REST (vezi CONTRACTS.md)
      ▼
 [apps/api]  Node/TS orchestrator + Remotion render (P1)
      │  REST intern
      ▼
 [services/brain]  Python FastAPI: analiză audio + LLM (P3)
      │
      ├─ librosa (BPM, energie, self-similarity → refren)
      ├─ Gemini API (audio → versuri cu timestamp, hook sanity-check, concepte, next wave)
      └─ assets/broll/ (bibliotecă pregătită cu Veo/Pexels)

 Storage: disc local ./data/{project_id}/… servit static de apps/api
```

**Decizii:**
- **LLM principal: Gemini API** (cheie gratuită din Google AI Studio). Abonamentele Claude Pro și Gemini Pro sunt pentru chat/CLI și **nu includ API**. Claude API e opțional, doar dacă cineva are credite.
- **Render: Remotion** (template-uri React, randare locală pe laptopul P1). Fallback: FFmpeg drawtext, dacă Remotion dă bătăi de cap.
- **Fără DB**: JSON pe disc (`data/{project_id}/project.json`). Suficient pentru demo.
- **Fără cozi de job-uri**: render cu concurență limitată în procesul Node + polling din UI.
- **Monorepo**, 3 directoare, câte un owner fiecare → zero conflicte de merge.

## 5. Timeline (H+0 = startul oficial)

| Interval | Ce | Toată echipa |
|---|---|---|
| H+0 – 0:45 | Repo, scaffold pe directoare, `.env`, fiecare rulează mock-ul lui | Sync de kickoff (10 min) |
| H+0:45 – 5 | Fiecare construiește pe mock-uri (contractele sunt fixe) | |
| **H+5** | **Integrare #1**: o piesă → un clip, end-to-end, chiar urât | Sync 15 min |
| H+5 – 11 | Toate 4 template-urile, batch render, galerie, metrici | |
| **H+11** | **Integrare #2**: 10+ clipuri dintr-o piesă reală | Sync. **P3 postează 3–5 clipuri pe TikTok de test** |
| H+11 – 15 | Next wave, polish UI, stretch (doar dacă e verde) | Somn pe ture: câte 2–3h de om |
| **H+15** | **FEATURE FREEZE.** Doar bugfix + polish de acum | |
| H+15 – 19 | Seed demo: 2 piese pre-procesate, clipuri pre-randate, metrici reale de pe TikTok | |
| H+19 – 21 | Slide-uri (max 5) + video de backup al demo-ului | |
| H+21 – 23 | Repetiții pitch (3×), cronometrat | |
| H+23 – 24 | Buffer. Nimeni nu mai face push pe main | |

**Regula de aur:** la H+5 trebuie să existe un clip generat end-to-end. Dacă nu există, tăiem scope, nu dormim mai puțin.

## 6. Demo (3 minute)

1. **0:00–0:20 Problema**: „Un label are 200 de piese. Fiecare are nevoie de 30–50 de UGC-uri ca să aibă o șansă pe TikTok. Asta înseamnă oameni, zile, bani.”
2. **0:20–1:40 Live**: upload piesă → hook-uri detectate (forma de undă cu hook-ul evidențiat) → 30 de concepte în câteva secunde → **pornim randarea doar pentru 4 concepte** (câte unul pe format, ~1.5 min pe laptop). Cât se randează, arătăm conceptele (text, caption, rationale). Apoi deschidem galeria pre-randată a aceleiași piese (30 de clipuri din seed) și dăm play la 3. Cele 4 clipuri live apar în galerie spre final.
3. **1:40–2:20 Dovada**: „Am postat 5 clipuri aseară. Iată views-urile reale.” → Next wave generat din câștigători.
4. **2:20–2:50 Business**: cost per clip (~cenți), timp (~13 min pentru 30 de clipuri pe un laptop vs. 2 zile de filmat și editat), cum îl folosește un label de luni.
5. **2:50–3:00 Închidere**: „HookLab: hook-ul piesei tale, în 30 de feluri, fără o zi de filmare.”

Backup: video înregistrat al demo-ului complet, în caz că pică wifi-ul sau render-ul.

**Timpi măsurați** (12 dec., laptop P1: i7-11370H, 8 thread-uri; clipuri de 12s cu b-roll video):
- Analiză + concepte: ~5s pe piesă.
- Randare: ~25s pe clip, 2 clipuri în paralel → 4 clipuri ≈ 1.5 min, 30 de clipuri ≈ 13 min. Mai multe clipuri în paralel sau preset x264 mai rapid nu ajută (blocajul e desenarea frame-urilor în Chrome).
- Înainte de demo: `npm run seed -- --n 30` pe piesele de demo, cu cel puțin 30 de minute înainte. API-ul rămâne pornit, ca galeria să fie servită local.
- În pitch nu promitem „30 de clipuri în 2 minute” pe laptop. Spunem: „conceptele sunt instant; randarea e paralelizabilă: pe laptop ~25s/clip, în cloud toate clipurile rulează simultan”. Asta din urmă e o estimare, nu am măsurat-o.

## 7. Riscuri

| Risc | Ce facem |
|---|---|
| Render-ul Remotion e lent | Confirmat: ~25s/clip pe laptopul P1. Pre-randăm galeria cu seed-ul; live randăm doar 4 clipuri |
| Gemini greșește timestamp-urile | librosa decide hook-ul, Gemini doar etichetează; versuri editabile în UI |
| Clipurile arată „AI slop” | Fonturi și stiluri TikTok native, text scurt, b-roll real (Pexels) > b-roll generat |
| Drepturi pe piese/poze | Folosim piese cu acordul organizatorilor (întrebăm pe Discord); menționăm asta în pitch |
| Limitele Claude Pro (P2) | P2 folosește Sonnet, sesiuni scurte cu sarcini precise, mock-uri; fallback pe Gemini CLI |
| Integrare târzie | Contracte fixe + fixture-uri; integrare forțată la H+5 și H+11 |

## 8. Checklist ÎNAINTE de start (fără cod)

- [ ] Cheie Gemini API din Google AI Studio (P3 o generează și o trimite privat celorlalți; nu intră în Git).
- [ ] Cheie Pexels API (gratuită), pentru b-roll.
- [ ] (opțional) Cheie Anthropic API cu credite.
- [ ] Toți: Node 20+, Python 3.11+, `ffmpeg` în PATH, Git, Chrome.
- [ ] Repo Git gol pe GitHub, toți 3 adăugați ca colaboratori.
- [ ] 2–3 piese românești + poze cu artiștii (cerem pe Discord ce putem folosi).
- [ ] Cont TikTok de test (P3), pentru postare la H+11.
- [ ] P3: listă de 30–50 de prompt-uri de b-roll, gata de rulat în Veo/Nano Banana la H+0.
- [ ] Fiecare citește `docs/TEAM.md` + `docs/CONTRACTS.md` + prompt-ul lui din `prompts/`.
