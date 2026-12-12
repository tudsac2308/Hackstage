# Beach, Please! Quests — contracte (sursa de adevăr)

Tipuri + API pentru `apps/api` (P1), `apps/web` (P2), `services/brain` (P3).
Nu schimba contractele fără acordul P1. Fixture-uri valide: `contracts/fixtures/quests/*.json`.
Toate timpurile sunt ISO 8601 UTC. Textele vizibile sunt în română.

## 1. Tipuri

```ts
type Category = "explorare" | "sport" | "artisti" | "parteneri" | "social" | "comunitate";

interface Zone {                // o „arenă” pe hartă; home-ul se swipe-uiește între zone
  id: string;                   // "main-stage"
  name: string;                 // "Main Stage"
  tagline: string;              // "Inima festivalului"
  order: number;                // poziția în carusel; main-stage = 0 (centrul), negative la stânga, pozitive la dreapta
  map: { x: number; y: number; size: "xl" | "l" | "m" };  // poziția pe harta de ansamblu (0–100)
  color: string;                // accent al zonei, ex. "#00FF00"
  emoji: string;                // icon temporar până avem ilustrații
  sponsor?: string;             // zonele sponsorizate au branding propriu
  unlock_level: number;         // 1 = deschisă de la început
  quest_count: number;          // calculat de API
  done_count?: number;          // pentru x-player-id
}
type Rarity = "common" | "rare" | "epic" | "legendary";
type Verification =
  | "qr"     // scanezi QR-ul rotativ de la o stație (camera nativă -> /claim?s=&t=)
  | "photo"  // urci o poză, AI-ul o verifică față de photo_prompt
  | "code"   // introduci un cod afișat pe ecranul scenei / la stand
  | "staff"  // staff-ul îți scanează QR-ul de profil și confirmă
  | "clip";  // urci poze/video, primești un clip TikTok (HookLab) + puncte

interface Quest {
  id: string;                 // "q-roata"
  title: string;              // "Urcă în roata panoramică"
  description: string;
  category: Category;
  rarity: Rarity;
  verification: Verification;
  xp: number;
  shells: number;             // scoici
  zone_id: string;            // "lunapark"
  spot: string;               // locul exact din zonă: "Roata panoramică"
  guide: string[];            // 2–4 replici ale ghidului Nibi, afișate pas cu pas la „Start quest”
  sponsor?: string;           // "Coca-Cola"
  artist?: string;            // pentru categoria "artisti" și quest-ul de clip
  photo_prompt?: string;      // doar verification="photo": ce trebuie să conțină poza
  station_id?: string;        // doar verification="qr"
  flash?: boolean;            // quest flash (publicat de Quest Master)
  starts_at?: string;
  ends_at?: string;           // flash: countdown în UI
  max_completions?: number;   // "primii 100"
  completions: number;        // câți l-au făcut deja
  done?: boolean;             // doar în GET /api/quests, pentru jucătorul curent
}

interface Player {
  id: string;                 // "p-7f3a"
  nickname: string;           // pseudonim, unic (case-insensitive)
  avatar: string;             // un emoji
  xp: number;
  shells: number;             // sold calculat din ledger
  level: number;              // floor(sqrt(xp / 100)) + 1
  rank_day: number;
  rank_all: number;
  created_at: string;
}

interface Completion {
  id: string;
  player_id: string;
  quest_id: string;
  status: "approved" | "rejected";
  reason?: string;            // ex. motivul AI-ului la respingere / acceptare
  xp: number;                 // 0 dacă rejected
  shells: number;
  created_at: string;
}

interface LeaderboardEntry { rank: number; player_id: string; nickname: string; avatar: string; xp: number; }
interface Leaderboard {
  scope: "day" | "all";
  top: LeaderboardEntry[];          // max 100
  me?: LeaderboardEntry;            // dacă trimiți x-player-id
  around_me?: LeaderboardEntry[];   // 2 deasupra + 2 dedesubt
}

interface TriviaQuestion { q: string; options: string[]; }   // 4 variante; răspunsul NU vine la client
interface Duel {
  id: string;
  challenger: { id: string; nickname: string; avatar: string };
  opponent:   { id: string; nickname: string; avatar: string };
  stake: number;                    // scoici puse de fiecare (0 = fără miză)
  status: "pending" | "active" | "done" | "declined";
  questions: TriviaQuestion[];      // 5
  answers: Record<string, (number | null)[]>;  // player_id -> alegerea pe fiecare întrebare
  scores: Record<string, number>;   // player_id -> răspunsuri corecte
  winner_id?: string | null;        // null = egal
  created_at: string;
}

interface Reward {
  id: string;
  name: string;                     // "Coca-Cola Zero rece"
  description: string;
  tier: "shop" | "competitive" | "guaranteed";
  cost: number;                     // scoici; 0 pentru competitive/guaranteed
  stock: number;                    // rămase acum
  sponsor?: string;
  emoji: string;
}

interface Voucher {
  code: string;                     // "BP-4K9Q-7TXM", apare ca QR -> /staff?v=CODE
  reward_id: string;
  reward_name: string;
  player_id: string;
  status: "issued" | "used";
  created_at: string;
  used_at?: string;
}

interface FeedItem {                // pentru /screen și „ce se întâmplă acum”
  id: string;
  kind: "completion" | "duel" | "reward" | "flash" | "level_up";
  text: string;                     // "🦈 Rechinu a urcat în roata panoramică (+50 XP)"
  created_at: string;
}
```

## 2. API (`apps/api`, :4000, prefix `/api`)

Header-e: `x-player-id` (jucătorul curent), `x-staff-pin` (staff/admin; PIN din `.env` `STAFF_PIN`, implicit `1234`).
Erori: `{ "error": "mesaj în română" }` cu 400/401/404/409.

### Jucători
| Metodă | Rută | Body | Răspuns |
|---|---|---|---|
| POST | `/api/players` | `{nickname, avatar}` | `Player` (409 dacă pseudonimul e luat) |
| GET | `/api/me` | — | `Player & { completed: string[] }` (id-urile quest-urilor făcute) |
| GET | `/api/players/:id` | — | `Player` (public, pentru duel/staff) |

### Zone + quests
| Metodă | Rută | Body | Răspuns |
|---|---|---|---|
| GET | `/api/zones` | — | `Zone[]` sortate după `order` (cu `done_count` pentru x-player-id) |
| GET | `/api/quests?zone=<id>` | — | `Quest[]` dintr-o zonă |
| GET | `/api/quests` | — | `Quest[]` (cu `done` pentru x-player-id; flash-urile active primele) |
| GET | `/api/quests/:id` | — | `Quest` |
| POST | `/api/claim` | `{station_id, token}` | `{completion: Completion, quest: Quest, player: Player}` |
| POST | `/api/quests/:id/photo` | multipart `photo` | `{completion, quest, player}` (completion poate fi `rejected` cu `reason`) |
| POST | `/api/quests/:id/code` | `{code}` | `{completion, quest, player}` |
| POST | `/api/quests/:id/clip` | multipart, 1–6 fișiere (jpg/png/webp/mp4/mov), orice nume de câmp | `{completion, quest, player, project_id, clip: Clip}` — punctele se dau imediat; clipul (format HookLab, `docs/CONTRACTS.md`) vine prin evenimentul `clip`. Cere API-ul pornit cu `API_MOCK=0` (altfel 503). |
| GET | `/api/clips` | — | `{player_id, quest_id, project_id, clip_id, notified, created_at, clip: Clip \| null}[]` — clipurile jucătorului |

Reguli: un quest o dată per jucător; `max_completions` respectat; fereastra `starts_at/ends_at` respectată.
QR rotativ: `token = HMAC-SHA256(station_secret, floor(now/30))` primele 10 caractere hex; se acceptă fereastra curentă și cea precedentă.

### Stații, staff, admin (cer `x-staff-pin`)
| Metodă | Rută | Body | Răspuns |
|---|---|---|---|
| GET | `/api/stations` | — | `{id, name, quest_id}[]` |
| GET | `/api/stations/:id/token` | — | `{token, url, expires_in}` — `url` = `/claim?s=<id>&t=<token>` |
| POST | `/api/staff/confirm` | `{player_id, quest_id}` | `{completion, quest, player}` |
| GET | `/api/vouchers/:code` | — | `Voucher & {player: {id, nickname, avatar}}` |
| POST | `/api/vouchers/:code/use` | — | `Voucher` (409 dacă e deja folosit) |
| POST | `/api/admin/quest-master` | `{situation}` | `{proposals: Quest[]}` (nepublicate, `flash: true`) |
| POST | `/api/admin/quests` | `Quest` (fără `completions`) | `Quest` publicat + eveniment `flash` |
| GET | `/api/admin/codes` | — | `{quest_id, title, code}[]` — codurile de afișat pe ecranul scenei / la stand |
| POST | `/api/admin/reset` | — | `{ok: true}` — reîncarcă seed-ul (pentru repetiții de demo) |

### Clasament, dueluri, premii
| Metodă | Rută | Body | Răspuns |
|---|---|---|---|
| GET | `/api/leaderboard?scope=day\|all` | — | `Leaderboard` |
| GET | `/api/feed` | — | `FeedItem[]` (ultimele 30) |
| POST | `/api/duels` | `{opponent_id, stake}` | `Duel` (`pending`; scoicile mizei se blochează) |
| GET | `/api/duels/:id` | — | `Duel` |
| GET | `/api/duels?mine=1` | — | `Duel[]` |
| POST | `/api/duels/:id/accept` | — | `Duel` (`active`) |
| POST | `/api/duels/:id/decline` | — | `Duel` (`declined`, miza se întoarce) |
| POST | `/api/duels/:id/answer` | `{index, choice}` | `{correct: boolean, duel: Duel}`; când ambii au răspuns la tot -> `done`, câștigătorul ia mizele + 30 XP |
| GET | `/api/rewards` | — | `Reward[]` |
| POST | `/api/rewards/:id/redeem` | — | `{voucher: Voucher, player: Player}` (409 fără scoici/stoc) |
| GET | `/api/vouchers` | — | `Voucher[]` ale jucătorului |

### QR (fără PIN)
`GET /api/qr?data=<text>&dark=000000&light=ffffff` → `image/svg+xml`. Web-ul nu are nevoie de bibliotecă de QR:
`<img src="/api/qr?data=${encodeURIComponent(url)}">`. Voucherele folosesc URL-ul `http://<host>:4000/ops/staff.html?v=<CODE>`.

### Ecrane de operare (P1, servite de API)
`/ops/screen.html` (proiector), `/ops/station.html?id=<station>` (QR rotativ), `/ops/staff.html`, `/ops/admin.html`, `/ops/` (index).
Parametru opțional `?web=http://<IP>:3000` = adresa aplicației de jucător (implicit același host, portul 3000).

### Evenimente live (SSE)
`GET /api/events` → `text/event-stream`. Fiecare mesaj: `event: <nume>` + `data: <JSON>`.

| event | data | Cine ascultă |
|---|---|---|
| `leaderboard` | `{scope:"day", top: LeaderboardEntry[]}` (max 10, throttled 1/s) | `/screen`, `/leaderboard` |
| `feed` | `FeedItem` | `/screen`, `/home` |
| `flash` | `Quest` | toate ecranele (banner + vibrație) |
| `duel` | `Duel` | `/duel/:id` (filtrează pe id) |
| `player` | `Player` | ecranul jucătorului (filtrează pe id; după claim/premiu/duel) |
| `clip` | `{player_id, project_id, clip: Clip}` | ecranul jucătorului (filtrează pe player_id); `clip.video_url` e MP4-ul gata (sau `status: "error"`) |

## 3. Brain (`services/brain`, :8000) — P3

| Metodă | Rută | Body | Răspuns |
|---|---|---|---|
| POST | `/verify-photo` | multipart `photo` + `prompt` | `{ok: boolean, confidence: number, reason: string}` (reason în română, max 140 caractere) |
| POST | `/quest-master` | `{situation, zones: {id, name}[], now: string, artists_now: string[]}` | `{quests: QuestDraft[]}` (1–3) |
| POST | `/trivia` | `{artists: string[], n: 5}` | `{questions: {q, options, answer}[]}` (`answer` = index 0–3) |

```ts
interface QuestDraft {
  title: string; description: string; category: Category; rarity: Rarity;
  verification: "qr" | "photo" | "code"; photo_prompt?: string;
  zone_id: string; spot: string; guide: string[];
  xp: number; shells: number; duration_min: number; max_completions?: number;
}
```
Reguli brain: nicio misiune cu alcool, apă/mare, noapte pe plajă sau aglomerare; zonele doar din lista primită.
Timeout din API: 8 s (15 s pentru `/verify-photo`). Dacă brain-ul pică: `/verify-photo` -> `{ok:true, confidence:0, reason:"Verificare AI indisponibilă, aprobat provizoriu"}`,
`/quest-master` și `/trivia` -> fixture-uri. Header de răspuns `x-quests-fallback: fixture`.

## 4. Valori de pornire (de calibrat)
| Raritate | XP | Scoici |
|---|---|---|
| common | 50 | 30 |
| rare | 120 | 80 |
| epic | 250 | 150 |
| legendary | 500 | 300 |
Duel câștigat: +30 XP + mizele. Primul quest al zilei: +20 XP bonus.
