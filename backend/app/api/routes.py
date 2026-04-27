import json
import re
from datetime import datetime
import shutil
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, File, UploadFile
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.core.security import require_api_key
from app.db.session import get_db
from app.models.entities import GeneratedAsset, PlatformDelivery, PostDraft, PostStatus, PromptRecord, SavedCharacter
from app.schemas.posts import DraftResponse, GenerateRequest, PlatformConnectionResponse, PlatformTokenConnectRequest, PublishNowRequest, ReviewUpdate, SavedCharacterCreate, SavedCharacterUpdate, ScheduledPostCreate, ScheduleRunResponse
from app.services.orchestrator import GenerationOrchestrator
from app.services.platforms.instagram_api import InstagramOAuthError
from app.services.platforms.x_api import XOAuthError
from app.services.publishing.service import publishing_service
from app.services.scheduler.service import draft_scheduler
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


@router.post("/drafts/upload", response_model=DraftResponse)
async def upload_draft(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    suffix = Path(file.filename or "upload.png").suffix or ".png"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)

    try:
        metadata = {"mode": "uploaded", "source": "manual_upload", "original_filename": file.filename}
        file_path, _ = asset_store.save_generated_asset(tmp_path, asset_name=f"upload-{datetime.utcnow().timestamp()}", metadata=metadata)
    finally:
        tmp_path.unlink(missing_ok=True)

    base_name = Path(file.filename or "uploaded-image").stem.replace("_", " ").replace("-", " ").strip() or "Uploaded image"
    prompt_record = PromptRecord(theme="uploaded", raw_prompt=base_name, enhanced_prompt=base_name, source="upload")
    db.add(prompt_record)
    db.flush()

    asset = GeneratedAsset(prompt_id=prompt_record.id, file_path=file_path, workflow_name="manual_upload", metadata_json=json.dumps(metadata))
    db.add(asset)
    db.flush()

    draft = PostDraft(
        asset_id=asset.id,
        title=base_name,
        caption="",
        hashtags="",
        tone="manual",
        status=PostStatus.draft,
        requires_review=True,
        target_platforms=json.dumps([]),
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return DraftResponse(id=draft.id, title=draft.title, caption=draft.caption, hashtags=draft.hashtags, tone=draft.tone, status=draft.status.value, target_platforms=json.loads(draft.target_platforms), scheduled_for=draft.scheduled_for)


@router.get("/drafts")
def list_drafts(db: Session = Depends(get_db)):
    drafts = db.query(PostDraft).order_by(PostDraft.created_at.desc()).all()
    return [serialize_draft(draft) for draft in drafts]


@router.get("/favorites")
def list_favorites(db: Session = Depends(get_db)):
    drafts = db.query(PostDraft).filter(PostDraft.is_favorite.is_(True)).order_by(PostDraft.created_at.desc()).all()
    return [serialize_draft(draft) for draft in drafts]


@router.get("/schedule")
def list_scheduled_drafts(db: Session = Depends(get_db)):
    drafts = (
        db.query(PostDraft)
        .filter(PostDraft.requires_review.is_(False))
        .order_by(PostDraft.scheduled_for.is_(None), PostDraft.scheduled_for.asc(), PostDraft.updated_at.desc())
        .all()
    )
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
            "error_message": delivery.error_message,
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

    if draft.requires_review is False and draft.status == PostStatus.generated:
        draft.status = PostStatus.approved
    if draft.requires_review is False:
        try:
            publishing_service.ensure_public_image_for_draft(db, draft)
        except Exception as exc:
            if draft.asset:
                metadata = _parse_asset_metadata(draft.asset)
                metadata["public_image_error"] = str(exc)
                draft.asset.metadata_json = json.dumps(metadata)
    if draft.scheduled_for:
        draft.status = PostStatus.scheduled
    publishing_service.refresh_schedule(db, draft)
    db.commit()
    db.refresh(draft)
    if draft.scheduled_for:
        draft_scheduler.schedule_marker(draft.id, draft.scheduled_for)
    return {"ok": True, "id": draft.id}


@router.post("/schedule", response_model=DraftResponse)
def schedule_post(request: ScheduledPostCreate, db: Session = Depends(get_db)):
    draft_id = request.draft_id or (request.draft_ids[0] if request.draft_ids else None)
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first() if draft_id is not None else None
    if request.scheduled_for.date() < datetime.utcnow().date():
        raise HTTPException(status_code=400, detail="Cannot schedule a post in the past")
    if "instagram" in request.target_platforms and not request.draft_ids and draft is None:
        raise HTTPException(status_code=400, detail="Instagram requires at least one image")

    if draft is None:
        prompt_record = PromptRecord(theme="scheduled-post", raw_prompt=request.caption or request.title or "scheduled post", enhanced_prompt=request.caption or request.title or "scheduled post", source="schedule")
        db.add(prompt_record)
        db.flush()
        asset = GeneratedAsset(prompt_id=prompt_record.id, file_path="", workflow_name="scheduled_post", metadata_json=json.dumps({"mode": "text-only", "source": "schedule"}))
        db.add(asset)
        db.flush()
        draft = PostDraft(
            asset_id=asset.id,
            title=request.title or "Untitled post",
            caption=request.caption or "",
            hashtags=request.hashtags or "",
            tone="manual",
            status=PostStatus.scheduled,
            requires_review=False,
            scheduled_for=request.scheduled_for,
            target_platforms=json.dumps(request.target_platforms),
        )
        db.add(draft)
        db.flush()
    elif draft.requires_review:
        raise HTTPException(status_code=400, detail="Only approved images can be scheduled")

    if request.title is not None:
        draft.title = request.title
    if request.caption is not None:
        draft.caption = request.caption
    if request.hashtags is not None:
        draft.hashtags = request.hashtags
    draft.target_platforms = json.dumps(request.target_platforms)
    draft.scheduled_for = request.scheduled_for
    draft.status = PostStatus.scheduled

    if request.draft_ids:
        draft_asset_ids: list[int] = []
        for extra_id in request.draft_ids:
            extra = db.query(PostDraft).filter(PostDraft.id == extra_id).first()
            if not extra or extra.requires_review or not extra.asset:
                raise HTTPException(status_code=400, detail="All carousel items must be approved drafts with assets")
            draft_asset_ids.append(extra.asset_id)
        payload_meta = {
            "carousel_draft_ids": request.draft_ids,
            "carousel_asset_ids": draft_asset_ids,
        }
        deliveries = db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft.id).all()
        for delivery in deliveries:
            existing_payload = json.loads(delivery.payload_json or "{}")
            if delivery.platform == "instagram" and len(request.draft_ids) > 1:
                existing_payload["carousel"] = payload_meta
            else:
                existing_payload.pop("carousel", None)
            delivery.payload_json = json.dumps(existing_payload)

    publishing_service.refresh_schedule(db, draft)
    _apply_quote_tweet_payload(db, draft.id, request)
    db.commit()
    db.refresh(draft)
    draft_scheduler.schedule_marker(draft.id, request.scheduled_for)
    return DraftResponse(
        id=draft.id,
        title=draft.title,
        caption=draft.caption,
        hashtags=draft.hashtags,
        tone=draft.tone,
        status=draft.status.value,
        target_platforms=json.loads(draft.target_platforms),
        scheduled_for=draft.scheduled_for,
        quote_tweet_url=request.quote_tweet_url,
        quote_tweet_id=_quote_tweet_id_from_request(request),
    )


@router.patch("/schedule/{draft_id}", response_model=DraftResponse)
def update_scheduled_post(draft_id: int, request: ScheduledPostCreate, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")
    if draft.requires_review:
        raise HTTPException(status_code=400, detail="Only approved images can be scheduled")
    if request.scheduled_for.date() < datetime.utcnow().date():
        raise HTTPException(status_code=400, detail="Cannot schedule a post in the past")

    selected_ids = request.draft_ids or []
    if not selected_ids and draft.asset and draft.asset.file_path:
        selected_ids = draft.carousel_draft_ids if hasattr(draft, "carousel_draft_ids") and draft.carousel_draft_ids else [draft.id]

    if "instagram" in request.target_platforms and not selected_ids:
        raise HTTPException(status_code=400, detail="Instagram requires at least one image")

    if request.title is not None:
        draft.title = request.title
    if request.caption is not None:
        draft.caption = request.caption
    if request.hashtags is not None:
        draft.hashtags = request.hashtags
    draft.target_platforms = json.dumps(request.target_platforms)
    draft.scheduled_for = request.scheduled_for
    draft.status = PostStatus.scheduled

    selected_drafts: list[PostDraft] = []
    draft_asset_ids: list[int] = []
    for selected_id in selected_ids:
        extra = db.query(PostDraft).filter(PostDraft.id == selected_id).first()
        if not extra or extra.requires_review or not extra.asset or not extra.asset.file_path:
            raise HTTPException(status_code=400, detail="All selected images must be approved drafts with assets")
        selected_drafts.append(extra)
        draft_asset_ids.append(extra.asset_id)

    if selected_drafts:
        lead_draft = selected_drafts[0]
        draft.asset_id = lead_draft.asset_id

    publishing_service.refresh_schedule(db, draft)
    _apply_quote_tweet_payload(db, draft.id, request)
    deliveries = db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft.id).all()
    for delivery in deliveries:
        existing_payload = json.loads(delivery.payload_json or "{}")
        if delivery.platform == "instagram" and draft_asset_ids:
            if len(selected_ids) > 1:
                existing_payload["carousel"] = {
                    "carousel_draft_ids": selected_ids,
                    "carousel_asset_ids": draft_asset_ids,
                }
            else:
                existing_payload.pop("carousel", None)
        else:
            existing_payload.pop("carousel", None)
        delivery.payload_json = json.dumps(existing_payload)

    db.commit()
    db.refresh(draft)
    draft_scheduler.schedule_marker(draft.id, request.scheduled_for)
    return DraftResponse(
        id=draft.id,
        title=draft.title,
        caption=draft.caption,
        hashtags=draft.hashtags,
        tone=draft.tone,
        status=draft.status.value,
        target_platforms=json.loads(draft.target_platforms),
        scheduled_for=draft.scheduled_for,
        quote_tweet_url=request.quote_tweet_url,
        quote_tweet_id=_quote_tweet_id_from_request(request),
    )


@router.get("/platforms", response_model=list[PlatformConnectionResponse])
def list_platform_connections(db: Session = Depends(get_db)):
    platforms = ["instagram", "x", "tiktok"]
    return [publishing_service.connector_status(db, platform) for platform in platforms]


@router.post("/platforms/{platform}/connect", response_model=PlatformConnectionResponse)
def connect_platform(platform: str, db: Session = Depends(get_db)):
    try:
        return publishing_service.connect_platform(db, platform)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except InstagramOAuthError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/platforms/{platform}/token", response_model=PlatformConnectionResponse)
def connect_platform_with_token(platform: str, payload: PlatformTokenConnectRequest, db: Session = Depends(get_db)):
    try:
        return publishing_service.connect_platform_with_token(
            db,
            platform,
            access_token=payload.access_token,
            account_label=payload.account_label,
            account_handle=payload.account_handle,
            instagram_account_id=payload.instagram_account_id,
            page_name=payload.page_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/platforms/instagram/callback", response_class=HTMLResponse)
async def instagram_callback(code: str | None = None, state: str | None = None, error: str | None = None, db: Session = Depends(get_db)):
    if error:
        return HTMLResponse(f"<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>Instagram connection failed</h1><p>{error}</p></body></html>", status_code=400)
    if not code or not state:
        return HTMLResponse("<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>Instagram connection failed</h1><p>Missing code or state.</p></body></html>", status_code=400)
    try:
        status = await publishing_service.complete_instagram_oauth(db, code, state)
    except InstagramOAuthError as exc:
        return HTMLResponse(f"<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>Instagram connection failed</h1><p>{str(exc)}</p></body></html>", status_code=400)
    return HTMLResponse(f"<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>Instagram connected</h1><p>{status.get('account_handle') or status.get('account_label') or 'Account linked successfully'} is ready for scheduled publishing.</p><script>window.close()</script></body></html>")


@router.get("/platforms/x/callback", response_class=HTMLResponse)
async def x_callback(code: str | None = None, state: str | None = None, error: str | None = None, db: Session = Depends(get_db)):
    if error:
        return HTMLResponse(f"<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>X connection failed</h1><p>{error}</p></body></html>", status_code=400)
    if not code or not state:
        return HTMLResponse("<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>X connection failed</h1><p>Missing code or state.</p></body></html>", status_code=400)
    try:
        status = await publishing_service.complete_x_oauth(db, code, state)
    except XOAuthError as exc:
        return HTMLResponse(f"<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>X connection failed</h1><p>{str(exc)}</p></body></html>", status_code=400)
    return HTMLResponse(f"<html><body style='font-family:sans-serif;background:#020617;color:#e2e8f0;padding:32px;'><h1>X connected</h1><p>{status.get('account_handle') or status.get('account_label') or 'Account linked successfully'} is ready for scheduled posting.</p><script>window.close()</script></body></html>")


@router.delete("/platforms/{platform}/connect", response_model=PlatformConnectionResponse)
def disconnect_platform(platform: str, db: Session = Depends(get_db)):
    try:
        return publishing_service.disconnect_platform(db, platform)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/schedule/run", response_model=ScheduleRunResponse)
def run_due_schedule(db: Session = Depends(get_db)):
    return publishing_service.publish_due_drafts(db)


@router.post("/schedule/{draft_id}/publish-now", response_model=ScheduleRunResponse)
def publish_scheduled_post_now(draft_id: int, request: PublishNowRequest | None = None, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")
    if draft.requires_review:
        raise HTTPException(status_code=400, detail="Only approved drafts can be published")

    publish_at = request.run_at if request and request.run_at else datetime.utcnow()
    draft.scheduled_for = publish_at
    draft.status = PostStatus.scheduled
    publishing_service.refresh_schedule(db, draft)
    db.commit()
    db.refresh(draft)
    return publishing_service.publish_due_drafts(db, now=publish_at)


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




def _quote_tweet_id_from_request(request: ScheduledPostCreate) -> str | None:
    explicit = (request.quote_tweet_id or "").strip()
    if explicit:
        return explicit
    quote_url = (request.quote_tweet_url or "").strip()
    if not quote_url:
        return None
    match = re.search(r"/(?:status|statuses)/(\d+)", quote_url) or re.search(r"(?:^|[^0-9])(\d{10,})(?:[^0-9]|$)", quote_url)
    return match.group(1) if match else None


def _apply_quote_tweet_payload(db: Session, draft_id: int, request: ScheduledPostCreate) -> None:
    quote_tweet_id = _quote_tweet_id_from_request(request)
    quote_tweet_url = (request.quote_tweet_url or "").strip() or None
    deliveries = db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft_id).all()
    for delivery in deliveries:
        payload = json.loads(delivery.payload_json or "{}")
        if delivery.platform == "x" and (quote_tweet_id or quote_tweet_url):
            if quote_tweet_id:
                payload["quote_tweet_id"] = quote_tweet_id
            if quote_tweet_url:
                payload["quote_tweet_url"] = quote_tweet_url
        else:
            payload.pop("quote_tweet_id", None)
            payload.pop("quote_tweet_url", None)
        delivery.payload_json = json.dumps(payload)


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


def _delete_draft_record(db: Session, draft: PostDraft, *, delete_files: bool = True) -> None:
    """Delete one draft without breaking shared assets/prompts.

    Uploaded images can be reused by scheduled/published posts, characters can keep
    preview assets, and text-only scheduled posts still have synthetic assets. Only
    delete the asset/prompt when nothing else references them.
    """
    asset = draft.asset
    prompt = asset.prompt if asset else None
    asset_id = asset.id if asset else None
    prompt_id = prompt.id if prompt else None

    db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft.id).delete(synchronize_session=False)
    db.delete(draft)
    db.flush()

    if asset and asset_id is not None:
        draft_refs = db.query(PostDraft).filter(PostDraft.asset_id == asset_id).count()
        character_refs = db.query(SavedCharacter).filter(SavedCharacter.preview_asset_id == asset_id).count()
        if draft_refs == 0 and character_refs == 0:
            if delete_files:
                _delete_asset_files(asset)
            db.delete(asset)
            db.flush()

    if prompt and prompt_id is not None:
        asset_refs = db.query(GeneratedAsset).filter(GeneratedAsset.prompt_id == prompt_id).count()
        character_refs = db.query(SavedCharacter).filter(SavedCharacter.prompt_id == prompt_id).count()
        if asset_refs == 0 and character_refs == 0:
            db.delete(prompt)


@router.delete("/drafts/{draft_id}")
def delete_draft(draft_id: int, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")

    _delete_draft_record(db, draft)
    db.commit()
    return {"ok": True, "id": draft_id}


@router.delete("/schedule/{draft_id}")
def delete_scheduled_delivery(draft_id: int, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")

    db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft_id).delete(synchronize_session=False)
    draft.scheduled_for = None
    draft.target_platforms = json.dumps([])
    draft.status = PostStatus.approved if draft.requires_review is False else draft.status

    db.commit()
    db.refresh(draft)
    return serialize_draft(draft)


@router.delete("/published")
def delete_all_published_drafts(db: Session = Depends(get_db)):
    published_drafts = db.query(PostDraft).filter(PostDraft.status == PostStatus.published).all()
    deleted = len(published_drafts)

    for draft in published_drafts:
        _delete_draft_record(db, draft)

    db.commit()
    return {"ok": True, "deleted": deleted}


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

    quote_payload = next((json.loads(delivery.payload_json or "{}") for delivery in draft.deliveries if delivery.platform == "x"), {})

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
        "public_image_url": metadata.get("public_image", {}).get("link"),
        "public_image_error": metadata.get("public_image_error"),
        "quote_tweet_url": quote_payload.get("quote_tweet_url"),
        "quote_tweet_id": quote_payload.get("quote_tweet_id"),
        "carousel_draft_ids": [delivery_meta.get("carousel", {}).get("carousel_draft_ids", []) for delivery_meta in [json.loads(delivery.payload_json or "{}") for delivery in draft.deliveries]][0] if draft.deliveries else [],
        "delivery_error_message": next((delivery.error_message for delivery in draft.deliveries if delivery.error_message), None),
    }
