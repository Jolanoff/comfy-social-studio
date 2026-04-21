from datetime import datetime
from typing import Any, Literal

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


class ScheduledPostCreate(BaseModel):
    draft_id: int | None = None
    draft_ids: list[int] = Field(default_factory=list)
    title: str | None = None
    caption: str | None = None
    hashtags: str | None = None
    scheduled_for: datetime = Field(...)
    target_platforms: list[str] = Field(default_factory=lambda: ["instagram"])


class PlatformConnectionResponse(BaseModel):
    platform: str
    connected: bool
    account_label: str | None = None
    account_handle: str | None = None
    last_synced_at: str | None = None
    message: str | None = None
    source: str | None = None


class PlatformTokenConnectRequest(BaseModel):
    access_token: str = Field(..., min_length=10)
    account_label: str | None = None
    account_handle: str | None = None
    instagram_account_id: str | None = None
    page_name: str | None = None


class UploadedDraftCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    caption: str | None = None
    hashtags: str | None = None
    target_platforms: list[str] = Field(default_factory=lambda: ["instagram"])


class XPostCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    caption: str = Field(..., min_length=1, max_length=280)
    draft_id: int | None = None
    scheduled_for: datetime | None = None


class ScheduleRunResponse(BaseModel):
    published: list[dict[str, Any]]
    failed: list[dict[str, Any]] = Field(default_factory=list)


class ReviewUpdate(BaseModel):
    title: str | None = None
    caption: str | None = None
    hashtags: str | None = None
    scheduled_for: datetime | None = None
    target_platforms: list[str] | None = None
    status: str | None = None
    requires_review: bool | None = None
    is_favorite: bool | None = None
