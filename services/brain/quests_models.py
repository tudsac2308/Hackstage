"""Pydantic models for Beach, Please! Quests Brain endpoints (docs/QUESTS_CONTRACTS.md §3)."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import Field

from models import BaseContractModel

QuestCategory = Literal["explorare", "sport", "artisti", "parteneri", "social", "comunitate"]
QuestRarity = Literal["common", "rare", "epic", "legendary"]
QuestDraftVerification = Literal["qr", "photo", "code"]


class VerifyPhotoResponse(BaseContractModel):
    ok: bool
    confidence: float = Field(ge=0.0, le=1.0)
    reason: str = Field(max_length=140)


class ZoneRef(BaseContractModel):
    id: str
    name: str


class QuestMasterRequest(BaseContractModel):
    situation: str
    zones: list[ZoneRef] = Field(default_factory=list)
    now: str = ""
    artists_now: list[str] = Field(default_factory=list)


class QuestDraft(BaseContractModel):
    title: str
    description: str
    category: QuestCategory
    rarity: QuestRarity
    verification: QuestDraftVerification
    photo_prompt: Optional[str] = None
    zone_id: str
    spot: str
    guide: list[str] = Field(default_factory=list)
    xp: int = Field(ge=10, le=1000)
    shells: int = Field(ge=10, le=600)
    duration_min: int = Field(default=15, ge=5, le=120)
    max_completions: Optional[int] = Field(default=None, ge=1, le=5000)


class QuestMasterResponse(BaseContractModel):
    quests: list[QuestDraft]


class TriviaRequest(BaseContractModel):
    artists: list[str] = Field(default_factory=list)
    n: int = Field(default=5, ge=1, le=15)


class TriviaItem(BaseContractModel):
    q: str
    options: list[str]
    answer: int = Field(ge=0, le=3)


class TriviaResponse(BaseContractModel):
    questions: list[TriviaItem]
