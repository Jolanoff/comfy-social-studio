import json
import shutil
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.core.security import require_api_key
from app.db.session import get_db
from app.models.entities import GeneratedAsset, PlatformDelivery, PostDraft, PromptRecord, SavedCharacter
from app.schemas.posts import DraftResponse, GenerateRequest, ReviewUpdate, SavedCharacterCreate, SavedCharacterUpdate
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


@router.get("/favorites")
def list_favorites(db: Session = Depends(get_db)):
    drafts = db.query(PostDraft).filter(PostDraft.is_favorite.is_(True)).order_by(PostDraft.created_at.desc()).all()
    return [serialize_draft(draft) for draft in drafts]


@router.get("/characters")
def list_saved_characters(db: Session = Depends(get_db)):
    characters = db.query(SavedCharacter).order_by(SavedCharacter.updated_at.desc()).all()
    return [serialize_saved_character(character) for character in characters]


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


@router.post("/characters")
def create_saved_character(request: SavedCharacterCreate, db: Session = Depends(get_db)):
    if request.draft_id is not None:
        draft = db.query(PostDraft).filter(PostDraft.id == request.draft_id).first()
        if not draft or not draft.asset:
            raise HTTPException(status_code=404, detail="Draft not found")

        prompt = draft.asset.prompt
        if not prompt:
            raise HTTPException(status_code=400, detail="Draft has no reusable prompt")

        metadata = _parse_asset_metadata(draft.asset)
        character = SavedCharacter(
            name=request.name.strip(),
            prompt_id=prompt.id,
            preview_asset_id=draft.asset.id,
            positive_prompt=prompt.enhanced_prompt or prompt.raw_prompt,
            negative_prompt=metadata.get("negative_prompt"),
            notes=request.notes.strip() if request.notes else None,
        )
    else:
        positive_prompt = (request.positive_prompt or '').strip()
        if not positive_prompt:
            raise HTTPException(status_code=400, detail="Positive prompt is required when creating a character manually")
        character = SavedCharacter(
            name=request.name.strip(),
            positive_prompt=positive_prompt,
            negative_prompt=(request.negative_prompt or '').strip() or None,
            notes=request.notes.strip() if request.notes else None,
        )

    db.add(character)
    db.commit()
    db.refresh(character)
    return serialize_saved_character(character)


@router.patch("/characters/{character_id}")
def update_saved_character(character_id: int, update: SavedCharacterUpdate, db: Session = Depends(get_db)):
    character = db.query(SavedCharacter).filter(SavedCharacter.id == character_id).first()
    if not character:
        raise HTTPException(status_code=404, detail="Saved character not found")

    for field, value in update.model_dump(exclude_unset=True).items():
        if field == "name" and value is not None:
            setattr(character, field, value.strip())
        else:
            setattr(character, field, value)

    db.commit()
    db.refresh(character)
    return serialize_saved_character(character)


@router.post("/characters/{character_id}/preview")
async def upload_saved_character_preview(
    character_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    character = db.query(SavedCharacter).filter(SavedCharacter.id == character_id).first()
    if not character:
        raise HTTPException(status_code=404, detail="Saved character not found")

    suffix = Path(file.filename or "upload.png").suffix or ".png"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)

    try:
        saved_path = asset_store.save_uploaded_file(tmp_path, asset_name=f"character-{character.id}")
    finally:
        tmp_path.unlink(missing_ok=True)

    character.preview_image_path = saved_path
    db.commit()
    db.refresh(character)
    return serialize_saved_character(character)


@router.delete("/characters/{character_id}")
def delete_saved_character(character_id: int, db: Session = Depends(get_db)):
    character = db.query(SavedCharacter).filter(SavedCharacter.id == character_id).first()
    if not character:
        raise HTTPException(status_code=404, detail="Saved character not found")

    if character.preview_image_path:
        preview_path = Path(character.preview_image_path)
        if preview_path.exists():
            shutil.rmtree(preview_path.parent, ignore_errors=True)

    db.delete(character)
    db.commit()
    return {"ok": True, "id": character_id}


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
    db.query(SavedCharacter).delete()
    db.query(GeneratedAsset).delete()
    db.query(PromptRecord).delete()
    db.commit()
    return {"ok": True, "deleted": deleted}


def _asset_image_url(asset: GeneratedAsset | None) -> str | None:
    if not asset or not asset.file_path:
        return None
    marker = "/data/assets/"
    normalized = asset.file_path.replace('\\', '/')
    if marker not in normalized:
        return None
    relative = normalized.split(marker, 1)[1]
    return f"/assets/{relative}"


def serialize_saved_character(character: SavedCharacter):
    asset = None
    if character.preview_asset_id:
        asset = character.preview_asset
    preview_image_url = _asset_image_url(asset)
    if not preview_image_url and character.preview_image_path:
        preview_image_url = _asset_image_url(GeneratedAsset(file_path=character.preview_image_path))
    return {
        "id": character.id,
        "name": character.name,
        "positive_prompt": character.positive_prompt,
        "negative_prompt": character.negative_prompt,
        "notes": character.notes,
        "preview_image_url": preview_image_url,
        "created_at": character.created_at.isoformat() if character.created_at else None,
        "updated_at": character.updated_at.isoformat() if character.updated_at else None,
    }


def serialize_draft(draft: PostDraft):
    asset = draft.asset
    prompt = asset.prompt if asset else None
    image_url = _asset_image_url(asset)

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
