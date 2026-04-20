from datetime import datetime
from enum import Enum

from sqlalchemy import Boolean, DateTime, Enum as SqlEnum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class PostStatus(str, Enum):
    draft = "draft"
    approved = "approved"
    scheduled = "scheduled"
    queued = "queued"
    generated = "generated"
    published = "published"
    failed = "failed"


class PromptRecord(Base):
    __tablename__ = "prompts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    theme: Mapped[str] = mapped_column(String(255), index=True)
    raw_prompt: Mapped[str] = mapped_column(Text)
    enhanced_prompt: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(50), default="manual")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    assets: Mapped[list["GeneratedAsset"]] = relationship(back_populates="prompt")
    saved_characters: Mapped[list["SavedCharacter"]] = relationship(back_populates="prompt")


class GeneratedAsset(Base):
    __tablename__ = "generated_assets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    prompt_id: Mapped[int] = mapped_column(ForeignKey("prompts.id"))
    file_path: Mapped[str] = mapped_column(String(500))
    workflow_name: Mapped[str] = mapped_column(String(255))
    storage_provider: Mapped[str] = mapped_column(String(50), default="local")
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    metadata_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    prompt: Mapped[PromptRecord] = relationship(back_populates="assets")
    drafts: Mapped[list["PostDraft"]] = relationship(back_populates="asset")
    character_previews: Mapped[list["SavedCharacter"]] = relationship(back_populates="preview_asset")


class PostDraft(Base):
    __tablename__ = "post_drafts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("generated_assets.id"))
    title: Mapped[str] = mapped_column(String(255))
    caption: Mapped[str] = mapped_column(Text)
    hashtags: Mapped[str] = mapped_column(Text)
    tone: Mapped[str] = mapped_column(String(50), default="aesthetic")
    status: Mapped[PostStatus] = mapped_column(SqlEnum(PostStatus), default=PostStatus.draft)
    requires_review: Mapped[bool] = mapped_column(Boolean, default=True)
    is_favorite: Mapped[bool] = mapped_column(Boolean, default=False)
    scheduled_for: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    target_platforms: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    asset: Mapped[GeneratedAsset] = relationship(back_populates="drafts")
    deliveries: Mapped[list["PlatformDelivery"]] = relationship(back_populates="draft")


class SavedCharacter(Base):
    __tablename__ = "saved_characters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    prompt_id: Mapped[int | None] = mapped_column(ForeignKey("prompts.id"), nullable=True)
    preview_asset_id: Mapped[int | None] = mapped_column(ForeignKey("generated_assets.id"), nullable=True)
    preview_image_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    positive_prompt: Mapped[str] = mapped_column(Text)
    negative_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    prompt: Mapped[PromptRecord | None] = relationship(back_populates="saved_characters")
    preview_asset: Mapped[GeneratedAsset | None] = relationship(back_populates="character_previews")


class PlatformDelivery(Base):
    __tablename__ = "platform_deliveries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    draft_id: Mapped[int] = mapped_column(ForeignKey("post_drafts.id"))
    platform: Mapped[str] = mapped_column(String(50), index=True)
    status: Mapped[str] = mapped_column(String(50), default="draft")
    scheduled_for: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    payload_json: Mapped[str] = mapped_column(Text, default="{}")
    result_json: Mapped[str] = mapped_column(Text, default="{}")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    draft: Mapped[PostDraft] = relationship(back_populates="deliveries")


class PlatformConnection(Base):
    __tablename__ = "platform_connections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    platform: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    account_label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    account_handle: Mapped[str | None] = mapped_column(String(255), nullable=True)
    access_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    refresh_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[str] = mapped_column(Text, default="{}")
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
