import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.entities import PlatformDelivery, PostDraft
from app.schemas.posts import DraftResponse, GenerateRequest, ReviewUpdate
from app.services.orchestrator import GenerationOrchestrator

router = APIRouter()
orchestrator = GenerationOrchestrator()


@router.get("/health")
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
    return [
        {
            "id": draft.id,
            "title": draft.title,
            "caption": draft.caption,
            "hashtags": draft.hashtags,
            "tone": draft.tone,
            "status": draft.status.value,
            "target_platforms": json.loads(draft.target_platforms),
            "scheduled_for": draft.scheduled_for.isoformat() if draft.scheduled_for else None,
        }
        for draft in drafts
    ]


@router.get("/drafts/{draft_id}")
def get_draft(draft_id: int, db: Session = Depends(get_db)):
    draft = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")
    deliveries = db.query(PlatformDelivery).filter(PlatformDelivery.draft_id == draft_id).all()
    return {
        "id": draft.id,
        "title": draft.title,
        "caption": draft.caption,
        "hashtags": draft.hashtags,
        "tone": draft.tone,
        "status": draft.status.value,
        "target_platforms": json.loads(draft.target_platforms),
        "scheduled_for": draft.scheduled_for.isoformat() if draft.scheduled_for else None,
        "deliveries": [
            {
                "platform": delivery.platform,
                "status": delivery.status,
                "payload": json.loads(delivery.payload_json),
            }
            for delivery in deliveries
        ],
    }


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
