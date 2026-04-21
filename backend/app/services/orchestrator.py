import json
from datetime import datetime
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.entities import GeneratedAsset, PlatformDelivery, PostDraft, PostStatus, PromptRecord
from app.schemas.posts import GenerateRequest
from app.services.captions.generator import CaptionGenerator
from app.services.comfy.client import ComfyClient
from app.services.prompts.engine import PromptEngine
from app.services.publishers.draft_publishers import PUBLISHER_MAP
from app.services.scheduler.service import draft_scheduler
from app.services.storage.local_store import LocalAssetStore
from app.services.storage.public_image_store import PublicImageUploadError, public_image_store


class GenerationOrchestrator:
    """Coordinates prompt building, Comfy generation, asset storage, and draft records."""

    def __init__(self):
        self.prompt_engine = PromptEngine()
        self.caption_generator = CaptionGenerator()
        self.comfy = ComfyClient()
        self.storage = LocalAssetStore()

    async def create_draft(self, db: Session, request: GenerateRequest) -> PostDraft:
        prompt_result = self.prompt_engine.build(request.theme, request.raw_prompt, request.auto_enhance_prompt)

        prompt_record = PromptRecord(
            theme=request.theme,
            raw_prompt=prompt_result.raw_prompt,
            enhanced_prompt=prompt_result.enhanced_prompt,
            source=prompt_result.source,
        )
        db.add(prompt_record)
        db.flush()

        workflow = self.comfy.inject_prompt(
            self.comfy.load_workflow(request.workflow_name),
            prompt_result.enhanced_prompt,
            negative_prompt=request.negative_prompt or "lowres, bad anatomy, malformed hands, watermark, text",
            width=request.width,
            height=request.height,
            cfg=request.cfg,
            seed=request.seed,
        )
        generated_path, comfy_metadata = await self.comfy.generate_and_download(workflow)
        generated_path_obj = Path(generated_path)

        # Refuse placeholder artifacts here too, so a lower-level regression cannot silently recreate fake drafts.
        if comfy_metadata.get("mode") == "mock-fallback" or generated_path_obj.name == "mock-image.txt":
            raise HTTPException(status_code=502, detail=comfy_metadata.get("reason") or "ComfyUI generation did not produce an importable image")

        metadata = {
            "theme": request.theme,
            "prompt": prompt_result.enhanced_prompt,
            "negative_prompt": request.negative_prompt or "lowres, bad anatomy, malformed hands, watermark, text",
            "workflow_name": request.workflow_name,
            "width": request.width,
            "height": request.height,
            "cfg": request.cfg,
            "seed": request.seed,
            "generated_at": datetime.utcnow().isoformat(),
            "mode": comfy_metadata.get("mode", "draft-only"),
            "comfy": comfy_metadata,
        }

        try:
            metadata["public_image"] = await public_image_store.upload_cloudinary(generated_path)
        except PublicImageUploadError as exc:
            metadata["public_image_error"] = str(exc)

        file_path, _ = self.storage.save_generated_asset(
            generated_path,
            asset_name=f"asset-{prompt_record.id}",
            metadata=metadata,
        )

        asset = GeneratedAsset(
            prompt_id=prompt_record.id,
            file_path=file_path,
            workflow_name=request.workflow_name,
            metadata_json=json.dumps(metadata),
        )
        db.add(asset)
        db.flush()

        caption_package = self.caption_generator.generate(
            theme=request.theme,
            tone=request.tone,
            prompt=prompt_result.enhanced_prompt,
            platforms=request.target_platforms,
        )

        draft = PostDraft(
            asset_id=asset.id,
            title=caption_package.title,
            caption=caption_package.caption,
            hashtags=caption_package.hashtags,
            tone=request.tone,
            status=PostStatus.scheduled if request.scheduled_for else PostStatus.draft,
            requires_review=True,
            scheduled_for=request.scheduled_for,
            target_platforms=json.dumps(request.target_platforms),
        )
        db.add(draft)
        db.flush()

        for platform in request.target_platforms:
            publisher = PUBLISHER_MAP[platform]()
            payload = publisher.build_payload(
                title=draft.title,
                caption=draft.caption,
                hashtags=draft.hashtags,
                media_path=asset.file_path,
            )
            db.add(
                PlatformDelivery(
                    draft_id=draft.id,
                    platform=platform,
                    status="scheduled" if request.scheduled_for else "draft",
                    scheduled_for=request.scheduled_for,
                    payload_json=publisher.serialize(payload),
                )
            )

        if request.scheduled_for:
            draft_scheduler.schedule_marker(draft.id, request.scheduled_for)

        db.commit()
        db.refresh(draft)
        return draft
