# Beach, Please! Quests — web (P2)

Player screens of the Quests pivot (`docs/QUESTS_PLAN.md`, `docs/QUESTS_CONTRACTS.md`).
Vite + React + Tailwind v4 + motion. Mobile-first, texts in Romanian.

```bash
npm install
npm run dev          # http://localhost:3000 and http://<laptop-IP>:3000 for phones
```

- `/api/*` and `/files/*` are proxied to `apps/api` on `:4000` (`API_PROXY_TARGET` to change it).
- `VITE_MOCK=1` uses only `contracts/fixtures/quests/`; `VITE_MOCK=0` uses only the API;
  unset = API, with an automatic fallback to fixtures when the API is down (a yellow `DEMO` tag shows in the top bar).
- In fixture mode, QR and staff quests show a "Simulează" button so the loop runs with no server.

## Code map (`src/quests/`)
| File | What |
|---|---|
| `App.tsx` | routes; picks up P1's `src/ops/{Screen,Station,Staff,Admin}.tsx` automatically |
| `api.ts` / `mock.ts` | API client (`x-player-id`) and the fixture stand-in |
| `game.tsx` | player, zones, quests, active flash quest, SSE `/api/events` |
| `router.tsx` | tiny router: `navigate`, `Link`, `useLocation`, `match` |
| `ui.tsx` | theme pieces: `Hud`, `TabBar`, `Shell`, `RarityPill`, `RewardChips`, `FlashBanner` |
| `Nibi.tsx`, `Celebration.tsx`, `QuestResult.tsx`, `Qr.tsx` | guide, confetti, result screen, QR tile |
| `screens/` | `/`, `/home`, `/map`, `/zone/:id`, `/quest/:id`, `/claim`, `/me` (+ placeholders) |

The old HookLab UI (`src/App.tsx`, `src/components/`) is still in the tree but no longer mounted.
