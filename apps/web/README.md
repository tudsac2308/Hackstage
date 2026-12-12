# HookLab — web (P2)

UI-ul HookLab: Vite + React + Tailwind. Consumă API-ul din `apps/api` (port 4000), conform `docs/CONTRACTS.md`.

## Rulare locală

```bash
cd apps/web
cp .env.example .env.local   # VITE_MOCK=1 → fixture-uri, 0 → API live
npm install
npm run dev                  # http://localhost:3000
```

Verificare înainte de commit: `npm run lint && npm run build`.
