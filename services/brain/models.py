"""Pydantic models matching docs/CONTRACTS.md §1 and §3."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

Format = Literal["pov", "lyric_slideshow", "meme_text", "reaction_split"]
FontStyle = Literal["tiktok", "serif", "handwritten"]
TextPosition = Literal["top", "center", "bottom"]
ThemeStyle = Literal["dark", "light"]
ProjectStatus = Literal["uploaded", "analyzing", "analyzed", "error"]
ClipStatus = Literal["queued", "rendering", "done", "error"]
BrollKind = Literal["broll", "reaction"]
BrollSource = Literal["veo", "pexels", "nano_banana", "other"]


class BaseContractModel(BaseModel):
    model_config = ConfigDict(extra="ignore")


class LyricWord(BaseContractModel):
    start: float
    end: float
    text: str


class LyricLine(BaseContractModel):
    start: float
    end: float
    text: str
    words: Optional[list[LyricWord]] = None


class Hook(BaseContractModel):
    id: str
    start: float
    end: float
    score: float = Field(ge=0.0, le=1.0)
    label: str
    lyrics: str = ""


class SongAnalysis(BaseContractModel):
    duration: float
    bpm: float
    mood: list[str]
    themes: list[str]
    language: str
    waveform: list[float]
    lyrics: list[LyricLine]
    hooks: list[Hook]


class Project(BaseContractModel):
    id: str
    title: str
    artist: str
    created_at: str = ""
    audio_url: str = ""
    photos: list[str] = Field(default_factory=list)
    status: ProjectStatus = "analyzed"
    analysis: Optional[SongAnalysis] = None


class ConceptStyle(BaseContractModel):
    font: FontStyle = "tiktok"
    text_position: TextPosition = "center"
    theme: ThemeStyle = "dark"


class ConceptDraft(BaseContractModel):
    """Concept shape returned by POST /concepts (id & project_id assigned by apps/api)."""

    wave: int = 1
    format: Format
    hook_id: str
    overlay_text: list[str] = Field(default_factory=list)
    caption: str
    hashtags: list[str] = Field(default_factory=list)
    broll: list[str] = Field(default_factory=list)
    reaction_face: Optional[str] = None
    style: ConceptStyle = Field(default_factory=ConceptStyle)
    rationale: str


class Concept(ConceptDraft):
    """Full Concept shape with id and project_id."""

    id: str
    project_id: str


class Metrics(BaseContractModel):
    views: int = 0
    likes: int = 0
    shares: int = 0
    comments: int = 0
    avg_watch_pct: Optional[float] = None
    updated_at: Optional[str] = None


class Clip(BaseContractModel):
    id: str
    concept_id: str
    project_id: str
    status: ClipStatus = "done"
    progress: float = 1.0
    video_url: Optional[str] = None
    thumb_url: Optional[str] = None
    error: Optional[str] = None
    metrics: Optional[Metrics] = None


class WaveWinner(BaseContractModel):
    concept_id: str
    why: str


class WaveInsight(BaseContractModel):
    winners: list[WaveWinner]
    best_format: Format
    best_hook_id: str
    summary: str


class BrollItem(BaseContractModel):
    id: str
    file: str
    kind: BrollKind
    tags: list[str] = Field(default_factory=list)
    duration: float
    source: BrollSource = "other"


# --- Request / Response payloads for services/brain (§3) ---


class AnalyzeRequest(BaseContractModel):
    audio_path: str
    lyrics_text: Optional[str] = None


class ConceptsRequest(BaseContractModel):
    project: Project
    n: int = Field(default=10, ge=1, le=50)
    formats: Optional[list[Format]] = None
    hook_ids: Optional[list[str]] = None


class NextWaveRequest(BaseContractModel):
    project: Project
    concepts: list[Concept]
    clips: list[Clip]
    n: int = Field(default=10, ge=1, le=50)


class NextWaveResponse(BaseContractModel):
    insight: WaveInsight
    concepts: list[Concept]
