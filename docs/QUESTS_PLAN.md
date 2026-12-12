# Beach, Please! Quests — plan (pivot de la HookLab, 12 dec, ~H+5)

Pornește de la documentul lui P3 („Beach Please Quests — analiză, plan și tech stack”).
Ideea rămâne aceeași; construcția devine **web app pe telefon**, nu iOS nativ.

## 1. Pitch în 3 fraze
- 155.000 de oameni într-o zi la Costinești, fiecare cu telefonul în mână. Îl transformăm în controller.
- Quests prin tot NIBIRU, puncte, clasament live, dueluri între prieteni, premii reale plătite de sponsori.
- AI-ul verifică dovezile foto, un „Quest Master” mută mulțimea cu quests flash, iar quest-ul de clip
  transformă ce filmează fanii în clipuri TikTok cu piesa artistului (motorul HookLab).

Track: **Live & Festivals**, cu atingere la **Jackpot** prin quest-ul de clip.
Juriu relevant: Andrei Șelaru (CEO Beach, Please!), Mihai Ionică (web developer Nibiru / Beach, Please!).

## 2. De ce web și nu iOS nativ
| Nativ (planul P3) | Web (planul ăsta) |
|---|---|
| Mac + Xcode + iPhone fizic + cont Apple Developer | merge de pe Windows, orice telefon |
| juriul trebuie să instaleze din Xcode | juriul scanează un QR cu camera și joacă în browser |
| NFC, Wallet, Live Activities, App Clip | intră în pitch ca „versiunea nativă, pasul 2” |

Scanarea se face **cu camera nativă a telefonului**: fiecare QR e un URL care deschide aplicația web
direct pe acțiunea potrivită (claim, duel, confirmare staff, voucher). Nu construim scaner în aplicație.

## 3. Ce păstrăm din documentul lui P3
- Bucla: quest → verificare → XP + scoici → clasament live → duel → premiu (voucher).
- Două monede: **XP** (clasament, nu scade) și **scoici** (se cheltuie, nu se cumpără cu bani).
- QR rotativ la 30 s (HMAC), raritate, ferestre de timp, limită de completări, quests flash.
- Ledger append-only pentru scoici; serverul decide punctele, telefonul trimite doar dovezi.
- Reguli de siguranță: nicio misiune cu alcool, apă/mare noaptea sau aglomerare; pseudonime în clasament.

**Tăiem pentru hackathon:** NFC, Apple Wallet, Live Activities, App Clip, widget, geofence, App Attest,
Sign in with Apple, webhook Instagram, Supabase. Clasament „prieteni/crew” doar dacă rămâne timp.

## 4. Arhitectură
```
telefon (browser)  ──>  apps/web  (Vite + React, :3000, proxy /api -> :4000)
                              │
                              ▼
                        apps/api  (Fastify, :4000)   stare în memorie + data/quests/state.json
                        • quests, claim, staff, ledger, dueluri, premii, vouchere
                        • SSE /api/events: clasament, feed, quest flash, scor duel
                        • quest de clip -> pipeline-ul HookLab existent (Remotion)
                              │
                              ▼
                        services/brain (FastAPI, :8000, Gemini)
                        • /verify-photo   • /quest-master   • /trivia
```
- Fără DB, fără autentificare: jucătorul primește un `id` la înscriere, ținut în `localStorage`,
  trimis în header-ul `x-player-id`. Staff/admin: PIN din `.env` în header-ul `x-staff-pin`.
- Dacă brain-ul pică, API-ul răspunde cu fallback din fixture-uri (header `x-quests-fallback: fixture`),
  ca la HookLab. Demo-ul nu are voie să depindă de rețea pentru AI.
- Rețea demo: laptopul pe hotspot propriu; telefoanele intră pe `http://<IP-laptop>:3000`.
  Opțional tunel HTTPS (cloudflared) dacă hotspotul nu merge. Poza se face cu
  `<input type="file" accept="image/*" capture="environment">`, care merge și pe http.

## 5. Tematică și experiență de joc

### 5.1 Arată ca Beach, Please! 2027 (prim plan)
Preluat de pe beach-please.ro (12 dec 2026):
- **Fundal negru** `#000000` / `#05070A`, text alb, **verde neon** `#00FF00` (accent, butoane) și `#74F94D` (primar).
- **Titluri condensate, foarte mari, uppercase** (site-ul folosește Gravity; noi: `Anton` sau `Bebas Neue`
  din Google Fonts, fallback `Impact`). Text: **Geist** (sau Inter).
- **Butoane pill** verde neon cu text negru și glow verde: `box-shadow: 0 10px 24px -12px rgba(0,255,0,.55)`.
  Butoane secundare: negru `#050505`, bordură `#171717`, colțuri drepte. Carduri cu radius 22px.
- Ton: bold, energie mare, poze de noapte cu scenă și artificii. Line-up 2027: Lil Uzi Vert, Yeat,
  Swae Lee, Trippie Redd, Ken Carson.
- Nu folosim logo-ul oficial în cod; scriem „BEACH, PLEASE! QUESTS” cu fontul de titlu.

Culorile de raritate stau peste tema neagră: common gri `#A3A3A3`, rare albastru `#3B82F6`,
epic mov `#A855F7`, legendary auriu `#FACC15`. Verdele rămâne culoarea acțiunii.

### 5.2 Harta de zone, ca arenele dintr-un joc mobil
Mecanici inspirate din jocuri ca Clash Royale (arene, carduri pe rarități, sufix de progres), cu artă și
personaje proprii.
- **Ecranul principal e un carusel de zone pe orizontală.** Fiecare zonă ocupă tot ecranul, ca o arenă:
  nume uriaș, ilustrație/emoji mare, bara de progres „3/6 quests”, butonul „VEZI QUESTS”.
- **Main Stage stă în centru** (poziția 0), zona cea mai mare. Swipe stânga/dreapta duce în zonele vecine.
  Indicatori cu puncte jos, ca la arene.
- **Harta de ansamblu**: buton „HARTĂ” (sau pinch) arată toate zonele ca insule pe plajă, în jurul Main Stage.
  Tap pe o insulă = sari în acea arenă. Zonele sponsorizate au culoarea și numele brandului.
- **Zone blocate** până la un nivel (lacăt + „Nivel 3”), ca să existe progresie.
- **Quest-urile dintr-o zonă sunt carduri** cu ramă în culoarea rarității, swipe vertical/orizontal printre ele;
  cardurile legendary strălucesc. Quest-ul flash apare peste tot ca banner verde cu numărătoare inversă.
- Bara de jos cu 5 tab-uri: **Hartă · Clasament · Duel · Shop · Eu**.

Zonele (inspirate din ce există la NIBIRU):
| Poz. | Zonă | Ce conține | Sponsor (exemplu) |
|---|---|---|---|
| 0 | **Main Stage** (xl) | scena principală, coduri pe ecran, quests cu artiști | — |
| -1 | Golden Circle (l) | quests legendary, acces premium | — |
| +1 | Lunapark (l) | roata panoramică, Roller Rink, karting, tiroliană | — |
| -2 | Food Promenade (m) | food court, hidratare | Lidl |
| +2 | Sport Arena (m) | baschet, padel | — |
| -3 | Sponsor Village (m) | standuri de brand, încearcă produsul | Coca-Cola, OPPO, Orange |
| +3 | Muzeul Planetelor (m) | explorare, treasure hunt | — |
| +4 | Eco Camp (m) | reciclare, camping, comunitate | — |

### 5.3 „Start quest”: intri în modul quest cu ghidul
- La „START QUEST”, cardul se **extinde pe tot ecranul** (tranziție shared-element cu `motion` `layoutId`).
  Fundalul se colorează în culoarea zonei.
- Apare **Nibi**, ghidul (un extraterestru mic, original, de pe planeta NIBIRU, cu ochelari de soare și
  brățară de festival). Vorbește în bule de dialog, pas cu pas, din `quest.guide` (2–4 replici).
  Tap = replica următoare, ca dialogurile din jocuri.
- Jos: pașii („1. Mergi la roata panoramică · 2. Scanează QR-ul de la totem · 3. Ia-ți scoicile”) și butonul
  de verificare potrivit (poză / cod / „scanează cu camera” / clip).
- La succes: Nibi sare, confetti verde, **+XP și +scoici zboară spre bara de sus**, vibrație.
  La respingere: Nibi spune motivul AI-ului și oferă „Mai încearcă”.
- Replicile ghidului le generează AI-ul (P3) la seed și pentru quests flash, ca fiecare quest să aibă personalitate.

## 6. Ecrane (mobile-first, texte în română)
| Ruta | Ce face | Owner |
|---|---|---|
| `/` | înscriere: pseudonim + avatar emoji | P2 |
| `/home` | carusel de zone (arene) cu swipe, Main Stage în centru; bara cu XP, scoici, nivel, loc; banner flash | P2 |
| `/map` | harta de ansamblu: zonele ca insule, tap = sari în zonă | P2 |
| `/zone/:id` | cardurile de quests ale zonei, pe rarități, cu swipe | P2 |
| `/quest/:id` | modul quest: card extins pe tot ecranul, ghidul Nibi cu dialog, pași, verificare, animație de succes | P2 |
| `/claim?s=&t=` | aterizare din QR-ul rotativ: face claim automat și arată recompensa | P2 |
| `/leaderboard` | zi / general, live prin SSE, rândul meu evidențiat | P2 |
| `/duel/new?vs=` , `/duel/:id` | provocare din QR-ul prietenului, trivia live cu scor | P2 |
| `/shop` | premii, stoc live, voucherele mele (QR) | P2 |
| `/me` | QR-ul meu (pentru dueluri și staff), istoricul de quests | P2 |
| `/screen` | ecranul mare: clasament live + feed + quest flash (pentru proiector) | P1 |
| `/station/:id` | QR rotativ afișat pe laptop/tabletă la „totem” | P1 |
| `/staff` | confirmă quest de skill pentru un jucător scanat, marchează vouchere folosite | P1 |
| `/admin` | Quest Master: descrii situația, AI propune quests flash, aprobi și publici | P1 |

Ecranele de operare (P1) sunt pagini statice servite de API la `http://<host>:4000/ops/` (`apps/api/public/ops/`),
ca să nu depindă de starea `apps/web`. Tot `apps/web` rămâne al lui P2.
QR-urile se generează din API: `GET /api/qr?data=...` (SVG), deci web-ul nu are nevoie de bibliotecă de QR.

## 7. Cine ce face
**P1 (Claude Code) — `apps/api` (inclusiv ecranele de operare din `apps/api/public/ops/`), integrarea HookLab**
1. Contractele + fixture-urile (`docs/QUESTS_CONTRACTS.md`, `contracts/fixtures/quests/`). ← gata la H+5.5
2. API cu stare în memorie: jucători, quests, claim QR rotativ, cod, staff, ledger, clasament, SSE.
3. Dueluri trivia, premii, vouchere, Quest Master (proxy spre brain + publicare flash).
4. Seed demo: 25 quests, 8 premii, 300 de jucători falși cu XP distribuit realist.
5. Ecranele `/ops/screen.html`, `/ops/station.html`, `/ops/staff.html`, `/ops/admin.html`. ← gata
6. Quest de clip: upload poze/video → clip HookLab cu piesa artistului → puncte.

**P2 (Claude Pro) — `apps/web` (ecranele de jucător)**
1. Ruta + layout mobil, client API cu `x-player-id`, hook `useEvents()` pentru SSE.
2. Tema Beach, Please! (§5.1), apoi `/`, `/home` (carusel de zone), `/zone/:id`, `/quest/:id` (modul quest cu Nibi), `/claim` pe fixture-uri, apoi pe API.
3. `/leaderboard` live, `/me` cu QR, `/shop` cu vouchere QR.
4. `/duel` trivia live. Animații de recompensă (motion), haptics (`navigator.vibrate`).

**P3 (Gemini) — `services/brain` + conținut**
1. `POST /verify-photo`: Gemini vision verifică poza față de `photo_prompt`, răspuns în română.
2. `POST /quest-master`: din situația scrisă de organizator propune 1–3 quests flash în JSON, cu filtru de
   siguranță (fără alcool, apă, aglomerare). Organizatorul aprobă, AI-ul nu publică singur.
3. `POST /trivia`: 5 întrebări despre line-up/festival, 4 variante, răspuns corect separat.
4. Ghidul Nibi: replicile `guide` pentru fiecare quest (generate cu Gemini, verificate de om) și un desen/SVG simplu al lui Nibi.
5. Conținutul seed: textele pentru quests, premii, întrebări de rezervă (fixture-urile din contracte sunt punctul de plecare).
6. Pitch: slide-ul de business + scriptul demo-ului.

## 8. Timeline (H+0 = 10:50 sâmbătă, H+24 = 10:50 duminică)
| Ora | Țintă |
|---|---|
| H+5 → H+6 (16:00–17:00) | contracte + fixture-uri; P2 pornește pe fixture-uri; P3 pornește brain-ul pe mock |
| H+6 → H+11 (17:00–22:00) | **bucla de bază cap-coadă**: înscriere → quest → QR rotativ / poză AI → puncte → clasament live pe `/screen` |
| H+11 (22:00) | **checkpoint**: dacă bucla nu merge pe un telefon real, toată echipa stă pe ea până merge |
| H+11 → H+15 (22:00–02:00) | dueluri trivia, shop + vouchere + staff, Quest Master + quest flash pe toate telefoanele |
| H+15 → H+18 (02:00–05:00) | quest de clip (HookLab), seed demo curat, polish, animații |
| H+18 (05:00) | **îngheț**: nicio funcție nouă |
| H+18 → H+24 | 3 repetiții cronometrate, video de rezervă al demo-ului, slide-uri |

**Ordinea de tăiere** dacă rămânem în urmă: quest de clip → Quest Master → dueluri → shop.
Nu se taie: bucla de bază, verificarea foto cu AI, clasamentul live pe ecranul mare, caruselul de zone + modul quest cu Nibi.

## 9. Demo (3 minute, juriul joacă)

**Pornire:** din `apps/api`, `npm run demo -- --reset --sim` pornește brain + API + web, plus simulatorul,
și afișează adresele pentru telefon, proiector (`/ops/screen.html`), Quest Master (`/ops/admin.html`) și totemuri (`/ops/station.html`).
Laptopul și telefoanele trebuie să fie pe același Wi-Fi/hotspot.

1. **Cârlig (15 s)**: „155.000 de oameni într-o zi. Fiecare are telefonul în mână. Noi îl facem controller.”
2. **Juriul intră (30 s)**: QR pe ecran → pseudonim → un jurat scanează QR-ul rotativ de pe „totem”;
   numele lui urcă în clasamentul de pe proiector.
3. **AI verifică poza (30 s)**: poză cu afișul festivalului → AI-ul acceptă și explică de ce; o poză greșită e respinsă.
4. **Quest Master (30 s)**: „zona food e aglomerată, trimite oamenii spre roata panoramică” → AI propune quest
   flash → aprobăm → toate telefoanele din sală primesc banner-ul.
5. **Duel (25 s)**: provocăm un jurat prin QR-ul de profil, trivia live, scorul pe ecranul mare.
6. **Premiu (15 s)**: cheltuim scoici pe un premiu de sponsor; voucherul QR e scanat de „staff”.
7. **Clip (15 s)**: quest „filmează-ți reacția” → clip TikTok gata, cu piesa artistului.
8. **Business (20 s)**: sponsorul plătește per activare verificată; organizatorul primește o pârghie
   pentru mulțime; pilot pe un eveniment NIBIRU, apoi Beach, Please! 2027.

## 10. Monetizare (slide)
- **Quests sponsorizate**, plătite per activare verificată (nu per afișare). Partenerii 2026 sunt deja
  branduri de consum: Coca-Cola, Lidl, eMAG, OPPO, Orange, Banca Transilvania, Mastercard, Takis.
- **Premii plătite de sponsori** (food, băuturi non-alcoolice, merch) și capacitate existentă
  (Fast Lane, upgrade de zonă) care costă puțin organizatorul.
- **Upsell**: cine a gustat Golden Circle/Fast Lane printr-un premiu e client probabil pentru VIP la ediția următoare.
- **Date pentru organizator**: fluxuri între zone, efectul quests flash asupra aglomerației.
- **UGC**: quest-ul de clip produce mii de clipuri cu piesele artiștilor din line-up (Jackpot).

## 11. Riscuri
| Risc | Soluția |
|---|---|
| Wi-Fi-ul sălii pică | hotspot propriu; fallback din fixture-uri pentru AI; video de rezervă |
| Gemini lent/căzut la demo | timeout 8 s, apoi fallback „aprobat de staff” + mesaj; poze de test pregătite |
| P2 supraîncărcat | P1 ia ecranele de operare; ordinea de tăiere de mai sus |
| QR-ul rotativ expiră în timp ce juratul scanează | fereastră acceptată: curentă + precedentă (60 s efectiv) |
| Juriul vede „încă o aplicație de festival” | demo-ul deschide cu AI (poză + Quest Master) și cu juriul jucând |

## 12. HookLab
Codul HookLab rămâne în repo. Pipeline-ul de randare devine motorul quest-ului de clip.
`docs/PLAN.md` și `docs/CONTRACTS.md` rămân valabile pentru partea de clipuri.
