"""HookLab Brain FastAPI service (port 8000) — docs/CONTRACTS.md §3."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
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


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
