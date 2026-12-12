"""HookLab Brain FastAPI service (port 8000) — docs/CONTRACTS.md §3."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from analyzer import analyze_song
from broll import load_broll_index
from concepts import generate_concepts
from config import GEMINI_API_KEY, GEMINI_MODEL
from models import (
    AnalyzeRequest,
    BrollItem,
    ConceptDraft,
    ConceptsRequest,
    NextWaveRequest,
    NextWaveResponse,
    SongAnalysis,
)
from next_wave import generate_next_wave
from quests_ai import generate_trivia, run_quest_master, verify_photo
from quests_models import (
    QuestMasterRequest,
    QuestMasterResponse,
    TriviaRequest,
    TriviaResponse,
    VerifyPhotoResponse,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("hooklab.brain")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    logger.info(
        "HookLab Brain started (model=%s, gemini_configured=%s)",
        GEMINI_MODEL,
        bool(GEMINI_API_KEY),
    )
    yield


app = FastAPI(
    title="HookLab Brain",
    version="0.1.0",
    description="Audio hook analysis, Romanian UGC concept generation, and next-wave optimization.",
    lifespan=lifespan,
)


@app.exception_handler(FileNotFoundError)
async def file_not_found_handler(_request: Request, exc: FileNotFoundError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"error": str(exc)})


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"error": str(exc)})


@app.exception_handler(Exception)
async def generic_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error in Brain API")
    return JSONResponse(status_code=500, content={"error": f"Internal brain error: {exc}"})


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True}


@app.get("/broll", response_model=list[BrollItem])
def get_broll() -> list[BrollItem]:
    return load_broll_index()


@app.post("/analyze", response_model=SongAnalysis)
def post_analyze(req: AnalyzeRequest) -> SongAnalysis:
    logger.info("POST /analyze audio_path=%s has_lyrics=%s", req.audio_path, bool(req.lyrics_text))
    return analyze_song(audio_path=req.audio_path, lyrics_text=req.lyrics_text)


@app.post("/concepts", response_model=list[ConceptDraft], response_model_exclude_none=True)
def post_concepts(req: ConceptsRequest) -> list[ConceptDraft]:
    logger.info(
        "POST /concepts project=%s n=%d formats=%s hook_ids=%s",
        req.project.id,
        req.n,
        req.formats,
        req.hook_ids,
    )
    return generate_concepts(
        project=req.project,
        n=req.n,
        formats=req.formats,
        hook_ids=req.hook_ids,
    )


@app.post("/next-wave", response_model=NextWaveResponse, response_model_exclude_none=True)
def post_next_wave(req: NextWaveRequest) -> NextWaveResponse:
    logger.info(
        "POST /next-wave project=%s concepts=%d clips=%d n=%d",
        req.project.id,
        len(req.concepts),
        len(req.clips),
        req.n,
    )
    return generate_next_wave(
        project=req.project,
        concepts=req.concepts,
        clips=req.clips,
        n=req.n,
    )


# --- Beach, Please! Quests endpoints (docs/QUESTS_CONTRACTS.md §3) ---


@app.post("/verify-photo", response_model=VerifyPhotoResponse)
async def post_verify_photo(
    photo: UploadFile = File(...),
    prompt: str = Form(""),
) -> VerifyPhotoResponse:
    photo_bytes = await photo.read()
    logger.info(
        "POST /verify-photo filename=%s bytes=%d prompt_len=%d",
        photo.filename,
        len(photo_bytes),
        len(prompt),
    )
    return await run_in_threadpool(verify_photo, photo_bytes, prompt)


@app.post("/quest-master", response_model=QuestMasterResponse, response_model_exclude_none=True)
def post_quest_master(req: QuestMasterRequest) -> QuestMasterResponse:
    logger.info(
        "POST /quest-master situation=%r zones=%d artists=%d",
        req.situation[:80],
        len(req.zones),
        len(req.artists_now),
    )
    return run_quest_master(req)


@app.post("/trivia", response_model=TriviaResponse)
def post_trivia(req: TriviaRequest) -> TriviaResponse:
    logger.info("POST /trivia artists=%s n=%d", req.artists, req.n)
    return generate_trivia(req)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
