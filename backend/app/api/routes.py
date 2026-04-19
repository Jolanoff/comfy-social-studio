import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.security import require_api_key
from app.db.session import get_db
from app.models.entities import GeneratedAsset, PlatformDelivery, PostDraft, PromptRecord
from app.schemas.posts import DraftResponse, GenerateRequest, ReviewUpdate
from app.services.orchestrator import GenerationOrchestrator
from app.services.storage.local_store import LocalAssetStore

health_router = APIRouter()
router = APIRouter(dependencies=[Depends(require_api_key)])
orchestrator = GenerationOrchestrator()
asset_store = LocalAssetStore()


@health_router.get("/health")
def healthcheck():
    return {"status": "ok"}


@router.post("/drafts", response_model=DraftResponse)
async def create_draft(request: GenerateRequest, db: Session = Depends(get_db)):
    draft = await orchestrator.create_draft(db, request)
    return DraftResponse(
        id=draft.id,
        title=draft.title,
        caption=draft.caption,
        hashtags=draft.hashtags,
        tone=draft.tone,
        status=draft.status.value,
        target_platforms=json.loads(draft.target_platforms),
        scheduled_for=draft.scheduled_for,
    )


@router.get("/drafts")
def list_drafts(db: Session = Depends(get_db)):
    drafts = db.query(PostDraft).order_by(PostDraft.created_at.desc()).all()
    return [serialize_draft(draft) for draft in drafts]


@router.get("/drafts/{draft_id}")
def get_draft(draft_id: int, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")
    deliveries = db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft_id).all()
    payload = serialize_draft(draft)
    payload["deliveries"] = [
        {
            "platform": delivery.platform,
            "status": delivery.status,
            "payload": json.loads(delivery.payload_json),
        }
        for delivery in deliveries
    ]
    return payload


@router.patch("/drafts/{draft_id}")
def update_draft(draft_id: int, update: ReviewUpdate, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")

    for field, value in update.model_dump(exclude_unset=True).items():
        if field == "target_platforms":
            setattr(draft, field, json.dumps(value))
        elif field == "status" and value:
            draft.status = value
        else:
            setattr(draft, field, value)

    db.commit()
    db.refresh(draft)
    return {"ok": True, "id": draft.id}


def _parse_asset_metadata(asset: GeneratedAsset | None) -> dict:
    if not asset or not asset.metadata_json:
        return {}
    try:
        return json.loads(asset.metadata_json)
    except json.JSONDecodeError:
        return {}


def _delete_asset_files(asset: GeneratedAsset | None) -> None:
    if not asset:
        return
    asset_store.delete_generated_asset(asset.file_path, _parse_asset_metadata(asset))


@router.delete("/drafts/{draft_id}")
def delete_draft(draft_id: int, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")

    asset = draft.asset
    prompt = asset.prompt if asset else None

    _delete_asset_files(asset)
    db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft_id).delete()
    db.delete(draft)

    if asset is not None:
        db.delete(asset)
    if prompt is not None:
        db.delete(prompt)

    db.commit()
    return {"ok": True, "id": draft_id}


@router.delete("/drafts")
def delete_all_drafts(db: Session = Depends(get_db)):
    drafts = db.query(PostDraft).all()
    deleted = len(drafts)

    seen_asset_ids: set[int] = set()
    for draft in drafts:
        asset = draft.asset
        if asset and asset.id not in seen_asset_ids:
            _delete_asset_files(asset)
            seen_asset_ids.add(asset.id)

    db.query(PlatformDelivery).delete()
    db.query(PostDraft).delete()
    db.query(GeneratedAsset).delete()
    db.query(PromptRecord).delete()
    db.commit()
    return {"ok": True, "deleted": deleted}


def serialize_draft(draft: PostDraft):
    asset = draft.asset
    prompt = asset.prompt if asset else None
    image_url = None
    if asset and asset.file_path:
        marker = "/data/assets/"
        normalized = asset.file_path.replace('\\', '/')
        if marker in normalized:
            relative = normalized.split(marker, 1)[1]
            image_url = f"/assets/{relative}"

    metadata = {}
    if asset and asset.metadata_json:
        try:
            metadata = json.loads(asset.metadata_json)
        except json.JSONDecodeError:
            metadata = {}

    return {
        "id": draft.id,
        "title": draft.title,
        "caption": draft.caption,
        "hashtags": draft.hashtags,
        "tone": draft.tone,
        "status": draft.status.value,
        "requires_review": draft.requires_review,
        "is_favorite": draft.is_favorite,
        "target_platforms": json.loads(draft.target_platforms),
        "scheduled_for": draft.scheduled_for.isoformat() if draft.scheduled_for else None,
        "created_at": draft.created_at.isoformat() if draft.created_at else None,
        "updated_at": draft.updated_at.isoformat() if draft.updated_at else None,
        "image_url": image_url,
        "asset_id": asset.id if asset else None,
        "raw_prompt": prompt.raw_prompt if prompt else None,
        "enhanced_prompt": prompt.enhanced_prompt if prompt else None,
        "negative_prompt": metadata.get("negative_prompt"),
        "generation_mode": metadata.get("mode"),
        "generation_reason": metadata.get("reason"),
        "downloaded_to": metadata.get("comfy", {}).get("downloaded_to") or metadata.get("downloaded_to"),
        "selected_output": metadata.get("comfy", {}).get("selected_output") or metadata.get("selected_output"),
    }
