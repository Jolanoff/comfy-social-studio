from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy.orm import Session

from app.models.entities import PlatformConnection, PlatformDelivery, PostDraft, PostStatus
from app.services.platforms.connectors import CONNECTOR_REGISTRY, PublishContent, serialize_connection_status, serialize_publish_result


class PublishingService:
    def connector_status(self, db: Session, platform: str) -> dict:
        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == platform).first()
        connector_cls = CONNECTOR_REGISTRY.get(platform)
        if connector_cls is None:
            raise ValueError(f"Unsupported platform: {platform}")
        connector = connector_cls(token=connection.access_token if connection else None)
        status = connector.status()
        if connection:
            status.connected = connection.is_active
            status.account_label = connection.account_label
            status.account_handle = connection.account_handle
            status.last_synced_at = connection.updated_at.isoformat() if connection.updated_at else None
        return serialize_connection_status(status)

    def connect_platform(self, db: Session, platform: str) -> dict:
        connector_cls = CONNECTOR_REGISTRY.get(platform)
        if connector_cls is None:
            raise ValueError(f"Unsupported platform: {platform}")
        connector = connector_cls(token="demo-connected")
        status = connector.connect()
        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == platform).first()
        if connection is None:
            connection = PlatformConnection(platform=platform)
            db.add(connection)
        connection.account_label = status.account_label
        connection.account_handle = status.account_handle
        connection.access_token = "demo-connected"
        connection.metadata_json = json.dumps({"message": status.message, "mode": "demo"})
        connection.is_active = True
        db.commit()
        db.refresh(connection)
        status.last_synced_at = connection.updated_at.isoformat() if connection.updated_at else status.last_synced_at
        return serialize_connection_status(status)

    def disconnect_platform(self, db: Session, platform: str) -> dict:
        connector_cls = CONNECTOR_REGISTRY.get(platform)
        if connector_cls is None:
            raise ValueError(f"Unsupported platform: {platform}")
        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == platform).first()
        connector = connector_cls(token=connection.access_token if connection else None)
        status = connector.disconnect()
        if connection:
            connection.is_active = False
            connection.access_token = None
            connection.metadata_json = json.dumps({"message": status.message})
            db.commit()
        return serialize_connection_status(status)

    def publish_due_drafts(self, db: Session, now: datetime | None = None) -> list[dict]:
        current_time = now or datetime.utcnow()
        due_deliveries = (
            db.query(PlatformDelivery)
            .filter(PlatformDelivery.status.in_(["scheduled", "queued"]))
            .filter(PlatformDelivery.scheduled_for.is_not(None))
            .filter(PlatformDelivery.scheduled_for <= current_time)
            .all()
        )
        results: list[dict] = []

        for delivery in due_deliveries:
            draft = db.query(PostDraft).filter(PostDraft.id == delivery.draft_id).first()
            if not draft or not draft.asset:
                delivery.status = "failed"
                delivery.error_message = "Draft or asset missing"
                continue

            connection = db.query(PlatformConnection).filter(PlatformConnection.platform == delivery.platform).first()
            if not connection or not connection.is_active:
                delivery.status = "failed"
                delivery.error_message = f"{delivery.platform} not connected"
                continue

            connector_cls = CONNECTOR_REGISTRY.get(delivery.platform)
            if connector_cls is None:
                delivery.status = "failed"
                delivery.error_message = f"Unsupported platform: {delivery.platform}"
                continue

            connector = connector_cls(token=connection.access_token)
            content = PublishContent(
                title=draft.title,
                caption=draft.caption,
                hashtags=draft.hashtags,
                media_path=draft.asset.file_path,
                scheduled_for=delivery.scheduled_for,
            )
            result = connector.publish(content)
            delivery.status = result.status
            delivery.result_json = serialize_publish_result(result)
            delivery.error_message = None
            results.append({
                "draft_id": draft.id,
                "platform": delivery.platform,
                "status": result.status,
                "permalink": result.permalink,
            })

            draft.status = PostStatus.generated if any(item.status != "published" for item in draft.deliveries if item.id != delivery.id) else PostStatus.published

        db.commit()
        return results

    def refresh_schedule(self, db: Session, draft: PostDraft) -> None:
        targets = json.loads(draft.target_platforms or "[]")
        existing = {delivery.platform: delivery for delivery in draft.deliveries}
        for platform in targets:
            delivery = existing.get(platform)
            if delivery is None:
                db.add(
                    PlatformDelivery(
                        draft_id=draft.id,
                        platform=platform,
                        status="scheduled" if draft.scheduled_for else "draft",
                        scheduled_for=draft.scheduled_for,
                        payload_json="{}",
                    )
                )
            else:
                delivery.scheduled_for = draft.scheduled_for
                delivery.status = "scheduled" if draft.scheduled_for else delivery.status
        for platform, delivery in existing.items():
            if platform not in targets:
                db.delete(delivery)
        db.flush()


publishing_service = PublishingService()
