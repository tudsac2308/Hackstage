# HookLab Brain (`services/brain`)

Python 3.11 FastAPI service (port `8000`) implementing `docs/CONTRACTS.md` §3:
- `GET /health`
- `GET /broll`
- `POST /analyze` (`librosa` + Gemini multimodal audio analysis)
- `POST /concepts` (Gemini structured JSON, Romanian TikTok UGC)
- `POST /next-wave` (metrics scoring + `WaveInsight` + wave N+1 concepts)

## Run locally (from repo root)
```bash
services/brain/.venv/bin/uvicorn main:app --app-dir services/brain --host 0.0.0.0 --port 8000 --reload
```

## Run tests
```bash
services/brain/.venv/bin/pytest services/brain/tests -v
```

## Re-index B-roll after adding MP4 clips to `assets/broll/`
```bash
services/brain/.venv/bin/python services/brain/scripts/index_broll.py --source veo
```
