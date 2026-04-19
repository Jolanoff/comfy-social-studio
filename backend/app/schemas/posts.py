from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class SavedCharacterCreate(BaseModel):
    draft_id: int | None = None
    name: str = Field(..., min_length=1, max_length=255)
    positive_prompt: str | None = None
    negative_prompt: str | None = None
    notes: str | None = None


class SavedCharacterUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    notes: str | None = None


class GenerateRequest(BaseModel):
    theme: str = Field(..., min_length=2)
    raw_prompt: str | None = None
    negative_prompt: str | None = None
    tone: str = "aesthetic"
    workflow_name: str = "jolan_advanced_workflow.json"
    target_platforms: list[Literal["x", "instagram", "civitai", "pinterest"]] = ["x"]
    scheduled_for: datetime | None = None
    auto_enhance_prompt: bool = True
    width: int | None = Field(default=None, ge=64, le=4096)
    height: int | None = Field(default=None, ge=64, le=4096)
    cfg: float | None = Field(default=None, ge=0, le=100)
    seed: int | None = Field(default=None, ge=0)


class DraftResponse(BaseModel):
    id: int
    title: str
    caption: str
    hashtags: str
    tone: str
    status: str
    target_platforms: list[str]
    scheduled_for: datetime | None


class ReviewUpdate(BaseModel):
    title: str | None = None
    caption: str | None = None
    hashtags: str | None = None
    scheduled_for: datetime | None = None
    target_platforms: list[str] | None = None
    status: str | None = None
    requires_review: bool | None = None
    is_favorite: bool | None = None
