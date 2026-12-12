"""Configuration and path helpers for HookLab Brain service."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BRAIN_DIR = Path(__file__).resolve().parent
REPO_ROOT = BRAIN_DIR.parent.parent

# Load root .env first, then optional local services/brain/.env
load_dotenv(REPO_ROOT / ".env")
load_dotenv(BRAIN_DIR / ".env", override=True)

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

_raw_data_dir = os.getenv("HOOKLAB_DATA_DIR", "./data")
DATA_DIR: Path = (
    Path(_raw_data_dir)
    if Path(_raw_data_dir).is_absolute()
    else (REPO_ROOT / _raw_data_dir).resolve()
)

ASSETS_BROLL_DIR: Path = REPO_ROOT / "assets" / "broll"
BROLL_INDEX_PATH: Path = ASSETS_BROLL_DIR / "index.json"
FIXTURES_DIR: Path = REPO_ROOT / "contracts" / "fixtures"
