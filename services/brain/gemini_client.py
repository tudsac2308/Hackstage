"""Google GenAI SDK wrapper for structured JSON and multimodal audio calls."""

from __future__ import annotations

import logging
import mimetypes
import time
from pathlib import Path
from typing import Any, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

from config import GEMINI_API_KEY, GEMINI_MODEL

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

_client: genai.Client | None = None
_fast_client: genai.Client | None = None

# Use inline bytes under 15 MB to avoid extra File API round-trips and cleanup.
INLINE_AUDIO_LIMIT_BYTES = 15 * 1024 * 1024

AUDIO_MIME_FALLBACKS = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
}


FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.1-flash-lite",
)

# Ordered by lowest latency to stay well within the 8-second Quests API SLA.
FAST_MODELS: tuple[str, ...] = (
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
)


def get_client() -> genai.Client | None:
    """Return a cached Gemini client if GEMINI_API_KEY is configured."""
    global _client
    if not GEMINI_API_KEY:
        return None
    if _client is None:
        _client = genai.Client(
            api_key=GEMINI_API_KEY,
            http_options=types.HttpOptions(
                timeout=65_000,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
    return _client


def get_fast_client() -> genai.Client | None:
    """Return a cached low-latency Gemini client (12s HTTP timeout — Gemini min is 10s, 1 attempt)."""
    global _fast_client
    if not GEMINI_API_KEY:
        return None
    if _fast_client is None:
        _fast_client = genai.Client(
            api_key=GEMINI_API_KEY,
            http_options=types.HttpOptions(
                timeout=12_000,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
    return _fast_client


def guess_audio_mime(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in AUDIO_MIME_FALLBACKS:
        return AUDIO_MIME_FALLBACKS[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "audio/mpeg"


def generate_structured(
    contents: Any,
    response_schema: type[T],
    system_instruction: str | None = None,
    temperature: float = 0.7,
    model: str | None = None,
) -> T:
    """Invoke Gemini and parse structured JSON strictly into response_schema.

    Fails over quickly across multiple healthy Flash models on 503/504/429 spikes.
    """
    client = get_client()
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is not configured in environment")

    primary = model or GEMINI_MODEL
    models_to_try = [primary]
    for fallback in FALLBACK_MODELS:
        if fallback not in models_to_try:
            models_to_try.append(fallback)

    last_exc: Exception | None = None
    for idx, mdl in enumerate(models_to_try):
        try:
            config = types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=response_schema,
                temperature=temperature,
                system_instruction=system_instruction,
            )
            response = client.models.generate_content(
                model=mdl,
                contents=contents,
                config=config,
            )
            if response.parsed is not None:
                return response_schema.model_validate(response.parsed)
            if response.text:
                return response_schema.model_validate_json(response.text)
            raise RuntimeError("Gemini returned an empty response")
        except Exception as exc:
            last_exc = exc
            if idx + 1 < len(models_to_try):
                logger.warning("Model %s failed (%s); retrying with %s", mdl, exc, models_to_try[idx + 1])
    assert last_exc is not None
    raise last_exc


def generate_structured_fast(
    contents: Any,
    response_schema: type[T],
    system_instruction: str | None = None,
    temperature: float = 0.4,
    models: tuple[str, ...] | None = None,
    budget_seconds: float = 6.2,
) -> T:
    """Low-latency structured Gemini call bounded within the 8-second Quests API SLA."""
    client = get_fast_client()
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is not configured in environment")

    models_to_try = list(models or FAST_MODELS)
    started = time.monotonic()
    last_exc: Exception | None = None

    for idx, mdl in enumerate(models_to_try):
        if idx > 0 and (time.monotonic() - started) > (budget_seconds - 2.2):
            break
        try:
            config = types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=response_schema,
                temperature=temperature,
                system_instruction=system_instruction,
            )
            response = client.models.generate_content(
                model=mdl,
                contents=contents,
                config=config,
            )
            if response.parsed is not None:
                return response_schema.model_validate(response.parsed)
            if response.text:
                return response_schema.model_validate_json(response.text)
            raise RuntimeError("Gemini returned an empty response")
        except Exception as exc:
            last_exc = exc
            if idx + 1 < len(models_to_try):
                logger.warning("Fast model %s failed (%s); trying %s", mdl, exc, models_to_try[idx + 1])

    assert last_exc is not None
    raise last_exc


def generate_structured_with_audio(
    audio_path: Path,
    prompt: str,
    response_schema: type[T],
    system_instruction: str | None = None,
    temperature: float = 0.2,
    model: str | None = None,
) -> T:
    """Invoke Gemini with an audio file (inline bytes or File API upload)."""
    client = get_client()
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is not configured in environment")

    size = audio_path.stat().st_size
    mime_type = guess_audio_mime(audio_path)

    if size <= INLINE_AUDIO_LIMIT_BYTES:
        audio_part = types.Part.from_bytes(
            data=audio_path.read_bytes(),
            mime_type=mime_type,
        )
        return generate_structured(
            contents=[audio_part, prompt],
            response_schema=response_schema,
            system_instruction=system_instruction,
            temperature=temperature,
            model=model,
        )

    uploaded = client.files.upload(file=str(audio_path))
    try:
        return generate_structured(
            contents=[uploaded, prompt],
            response_schema=response_schema,
            system_instruction=system_instruction,
            temperature=temperature,
            model=model,
        )
    finally:
        try:
            if uploaded.name:
                client.files.delete(name=uploaded.name)
        except Exception as exc:
            logger.debug("Ignoring cleanup error for uploaded file %s: %s", uploaded.name, exc)
