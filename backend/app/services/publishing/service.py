from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
from datetime import datetime
from mimetypes import guess_type
from pathlib import Path
from secrets import token_urlsafe

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import PlatformConnection, PlatformDelivery, PostDraft, PostStatus
from app.services.platforms.connectors import CONNECTOR_REGISTRY, PublishContent, serialize_connection_status, serialize_publish_result
from app.services.platforms.instagram_api import InstagramOAuthError, instagram_api_client
from app.services.platforms.x_api import XOAuthError, x_api_client
from app.services.storage.public_image_store import PublicImageUploadError, public_image_store


class PublishingService:
    async def _ensure_public_image(self, draft: PostDraft) -> str:
        asset_metadata = json.loads(draft.asset.metadata_json or "{}") if draft.asset and draft.asset.metadata_json else {}
        image_url = (asset_metadata.get("public_image") or {}).get("link")
        if image_url:
            return image_url

        if not draft.asset:
            raise InstagramOAuthError("Draft asset missing")

        try:
            uploaded = await public_image_store.upload_cloudinary(draft.asset.file_path)
        except PublicImageUploadError as exc:
            raise InstagramOAuthError(str(exc)) from exc

        asset_metadata["public_image"] = uploaded
        asset_metadata.pop("public_image_error", None)
        draft.asset.metadata_json = json.dumps(asset_metadata)
        return uploaded.get("link")

    def ensure_public_image_for_draft(self, db: Session, draft: PostDraft) -> dict | None:
        if not draft.asset:
            return None
        uploaded = asyncio.run(self._ensure_public_image(draft))
        db.add(draft.asset)
        db.commit()
        db.refresh(draft)
        return json.loads(draft.asset.metadata_json or "{}").get("public_image")

    def _ensure_env_instagram_connection(self, db: Session) -> PlatformConnection | None:
        if not settings.instagram_access_token or not settings.instagram_account_id:
            return None

        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == "instagram").first()
        if connection is None:
            connection = PlatformConnection(platform="instagram")
            db.add(connection)

        metadata: dict = {}
        if connection.metadata_json:
            try:
                metadata = json.loads(connection.metadata_json)
            except json.JSONDecodeError:
                metadata = {}
        metadata["instagram_account_id"] = settings.instagram_account_id
        if settings.instagram_page_name:
            metadata["page_name"] = settings.instagram_page_name
        metadata["mode"] = "env_token"

        connection.access_token = settings.instagram_access_token
        connection.account_label = settings.instagram_account_label or connection.account_label or "Instagram account"
        connection.account_handle = settings.instagram_account_handle or connection.account_handle
        connection.metadata_json = json.dumps(metadata)
        connection.is_active = True
        db.commit()
        db.refresh(connection)
        return connection

    def _ensure_env_x_connection(self, db: Session) -> PlatformConnection | None:
        if not settings.x_access_token:
            return None

        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == "x").first()
        if connection is None:
            connection = PlatformConnection(platform="x")
            db.add(connection)

        metadata: dict = {}
        if connection.metadata_json:
            try:
                metadata = json.loads(connection.metadata_json)
            except json.JSONDecodeError:
                metadata = {}
        metadata["mode"] = "env_token"

        connection.access_token = settings.x_access_token
        connection.account_label = settings.x_account_label or connection.account_label or "X account"
        connection.account_handle = settings.x_account_handle or connection.account_handle
        connection.metadata_json = json.dumps(metadata)
        connection.is_active = True
        db.commit()
        db.refresh(connection)
        return connection

    def _build_state(self) -> str:
        timestamp = str(int(datetime.utcnow().timestamp()))
        digest = hmac.new(settings.instagram_state_secret.encode(), timestamp.encode(), hashlib.sha256).hexdigest()
        return f"{timestamp}.{digest}"

    def _verify_state(self, state: str) -> bool:
        try:
            timestamp, signature = state.split('.', 1)
        except ValueError:
            return False
        expected = hmac.new(settings.instagram_state_secret.encode(), timestamp.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(signature, expected)

    def _build_x_state(self, code_verifier: str) -> str:
        nonce = token_urlsafe(12)
        payload = f"{nonce}.{code_verifier}"
        digest = hmac.new(settings.instagram_state_secret.encode(), payload.encode(), hashlib.sha256).hexdigest()
        return f"{payload}.{digest}"

    def _parse_x_state(self, state: str) -> str:
        try:
            nonce, code_verifier, signature = state.split('.', 2)
        except ValueError as exc:
            raise XOAuthError("Invalid X OAuth state") from exc
        payload = f"{nonce}.{code_verifier}"
        expected = hmac.new(settings.instagram_state_secret.encode(), payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise XOAuthError("Invalid X OAuth state")
        return code_verifier

    def get_instagram_authorize_url(self) -> str:
        state = self._build_state()
        return instagram_api_client.build_authorize_url(state)

    def get_x_authorize_url(self) -> str:
        code_verifier, code_challenge = x_api_client.generate_pkce_pair()
        state = self._build_x_state(code_verifier)
        return x_api_client.build_authorize_url(state, code_challenge)

    def connector_status(self, db: Session, platform: str) -> dict:
        if platform == "instagram":
            self._ensure_env_instagram_connection(db)
        if platform == "x":
            self._ensure_env_x_connection(db)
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
        if platform == "instagram":
            return {
                "platform": "instagram",
                "connected": False,
                "message": self.get_instagram_authorize_url(),
            }
        if platform == "x" and settings.x_client_id:
            return {
                "platform": "x",
                "connected": False,
                "message": self.get_x_authorize_url(),
            }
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

    def connect_platform_with_token(
        self,
        db: Session,
        platform: str,
        *,
        access_token: str,
        account_label: str | None = None,
        account_handle: str | None = None,
        instagram_account_id: str | None = None,
        page_name: str | None = None,
    ) -> dict:
        connector_cls = CONNECTOR_REGISTRY.get(platform)
        if connector_cls is None:
            raise ValueError(f"Unsupported platform: {platform}")

        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == platform).first()
        if connection is None:
            connection = PlatformConnection(platform=platform)
            db.add(connection)

        metadata: dict = {}
        if connection.metadata_json:
            try:
                metadata = json.loads(connection.metadata_json)
            except json.JSONDecodeError:
                metadata = {}
        if instagram_account_id:
            metadata["instagram_account_id"] = instagram_account_id
        if page_name:
            metadata["page_name"] = page_name
        metadata["mode"] = "manual_token"

        connection.access_token = access_token
        connection.account_label = account_label or connection.account_label or ("Instagram account" if platform == "instagram" else f"{platform.title()} account")
        connection.account_handle = account_handle or connection.account_handle
        connection.metadata_json = json.dumps(metadata)
        connection.is_active = True

        db.commit()
        db.refresh(connection)
        return self.connector_status(db, platform)

    async def complete_instagram_oauth(self, db: Session, code: str, state: str) -> dict:
        if not self._verify_state(state):
            raise InstagramOAuthError("Invalid OAuth state")
        token_data = await instagram_api_client.exchange_code(code)
        long_lived = await instagram_api_client.exchange_long_lived_token(token_data["access_token"])
        accounts = await instagram_api_client.get_accounts(long_lived["access_token"])
        business_account = None
        page_name = None
        for page in accounts.get("data", []):
            business_account = await instagram_api_client.get_instagram_business_account(page["id"], long_lived["access_token"])
            if business_account:
                page_name = page.get("name")
                break
        if not business_account:
            raise InstagramOAuthError("No Instagram business account found for this Facebook page")

        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == "instagram").first()
        if connection is None:
            connection = PlatformConnection(platform="instagram")
            db.add(connection)
        connection.account_label = business_account.get("name") or page_name or "Instagram account"
        connection.account_handle = f"@{business_account.get('username')}" if business_account.get("username") else None
        connection.access_token = long_lived["access_token"]
        connection.refresh_token = token_data.get("access_token")
        connection.metadata_json = json.dumps(
            {
                "instagram_account_id": business_account.get("id"),
                "page_name": page_name,
                "expires_at": long_lived.get("expires_at"),
            }
        )
        connection.is_active = True
        db.commit()
        db.refresh(connection)
        return self.connector_status(db, "instagram")

    async def complete_x_oauth(self, db: Session, code: str, state: str) -> dict:
        code_verifier = self._parse_x_state(state)
        token_data = await x_api_client.exchange_code(code, code_verifier)
        me = await x_api_client.get_me(token_data["access_token"])
        user = me.get("data") or {}

        connection = db.query(PlatformConnection).filter(PlatformConnection.platform == "x").first()
        if connection is None:
            connection = PlatformConnection(platform="x")
            db.add(connection)

        connection.account_label = user.get("name") or settings.x_account_label or "X account"
        username = user.get("username")
        connection.account_handle = f"@{username}" if username else settings.x_account_handle
        connection.access_token = token_data.get("access_token")
        connection.refresh_token = token_data.get("refresh_token")
        connection.metadata_json = json.dumps(
            {
                "mode": "oauth",
                "token_type": token_data.get("token_type"),
                "scope": token_data.get("scope"),
                "user_id": user.get("id"),
                "username": username,
            }
        )
        connection.is_active = True
        db.commit()
        db.refresh(connection)
        return self.connector_status(db, "x")

    def disconnect_platform(self, db: Session, platform: str) -> dict:
        if platform == "instagram" and settings.instagram_access_token and settings.instagram_account_id:
            raise ValueError("Instagram is configured from backend env, remove the env values to disconnect it")
        if platform == "x" and settings.x_access_token:
            raise ValueError("X is configured from backend env, remove the env values to disconnect it")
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

    async def _publish_instagram(self, draft: PostDraft, connection: PlatformConnection, content: PublishContent) -> tuple[object, str | None]:
        metadata = json.loads(connection.metadata_json or "{}")
        instagram_account_id = metadata.get("instagram_account_id")
        if not instagram_account_id:
            raise InstagramOAuthError("Instagram account id missing")

        connector_cls = CONNECTOR_REGISTRY["instagram"]
        connector = connector_cls(token=connection.access_token)
        payload = connector.build_payload(content)
        image_url = await self._ensure_public_image(draft)
        container = await instagram_api_client.create_media_container(instagram_account_id, image_url, payload["caption_text"], connection.access_token)
        published = await instagram_api_client.publish_media_container(instagram_account_id, container["id"], connection.access_token)
        result = connector.publish(content)
        result.external_id = published.get("id", result.external_id)
        result.details = {**(result.details or {}), "container": container, "publish": published, "image_url": image_url}
        return result, result.permalink

    async def _publish_instagram_carousel(self, drafts: list[PostDraft], connection: PlatformConnection, content: PublishContent) -> tuple[object, str | None]:
        metadata = json.loads(connection.metadata_json or "{}")
        instagram_account_id = metadata.get("instagram_account_id")
        if not instagram_account_id:
            raise InstagramOAuthError("Instagram account id missing")

        connector_cls = CONNECTOR_REGISTRY["instagram"]
        connector = connector_cls(token=connection.access_token)
        payload = connector.build_payload(content)
        child_ids: list[str] = []
        image_urls: list[str] = []

        for draft in drafts:
            image_url = await self._ensure_public_image(draft)
            image_urls.append(image_url)
            child = await instagram_api_client.create_media_container(instagram_account_id, image_url, "", connection.access_token)
            child_ids.append(child["id"])

        container = await instagram_api_client.create_carousel_container(instagram_account_id, child_ids, payload["caption_text"], connection.access_token)
        published = await instagram_api_client.publish_media_container(instagram_account_id, container["id"], connection.access_token)
        result = connector.publish(content)
        result.external_id = published.get("id", result.external_id)
        result.details = {**(result.details or {}), "container": container, "publish": published, "image_urls": image_urls, "children": child_ids, "carousel_count": len(drafts)}
        return result, result.permalink

    async def _publish_x(self, draft: PostDraft, connection: PlatformConnection, content: PublishContent) -> tuple[object, str | None]:
        connector_cls = CONNECTOR_REGISTRY["x"]
        connector = connector_cls(token=connection.access_token)
        result = connector.publish(content)

        text = "\n\n".join(part for part in [content.caption.strip(), content.hashtags.strip()] if part.strip()) or content.title.strip()
        if not text:
            raise XOAuthError("X post text is empty")

        media_ids: list[str] = []
        if draft.asset and draft.asset.file_path:
            media_path = Path(draft.asset.file_path)
            media_bytes = media_path.read_bytes()
            media_type = guess_type(media_path.name)[0] or "application/octet-stream"
            upload = await x_api_client.upload_media(connection.access_token, media_bytes, media_type)
            media_id = upload.get("media_id_string") or str(upload.get("media_id")) if upload.get("media_id") else None
            if not media_id:
                raise XOAuthError("X media upload did not return a media id")
            media_ids.append(media_id)

        quote_fallback_used = False
        try:
            tweet = await x_api_client.create_tweet(connection.access_token, text, media_ids or None, content.quote_tweet_id)
        except XOAuthError as exc:
            quote_url = (content.quote_tweet_url or "").strip()
            is_quote_forbidden = content.quote_tweet_id and "Quoting this post is not allowed" in str(exc)
            if not is_quote_forbidden or not quote_url:
                raise
            fallback_text = text if quote_url in text else "\n\n".join([text, quote_url])
            tweet = await x_api_client.create_tweet(connection.access_token, fallback_text, media_ids or None, None)
            text = fallback_text
            quote_fallback_used = True

        tweet_id = (tweet.get("data") or {}).get("id")
        username = connection.account_handle.lstrip("@") if connection.account_handle else None
        permalink = f"https://x.com/{username}/status/{tweet_id}" if username and tweet_id else None
        result.external_id = tweet_id or result.external_id
        result.permalink = permalink
        result.details = {
            **(result.details or {}),
            "tweet": tweet,
            "media_ids": media_ids,
            "quote_tweet_id": content.quote_tweet_id,
            "quote_tweet_url": content.quote_tweet_url,
            "quote_fallback_used": quote_fallback_used,
            "published_text": text,
        }
        return result, permalink

    def publish_due_drafts(self, db: Session, now: datetime | None = None, include_all_scheduled: bool = False) -> list[dict]:
        current_time = now or datetime.utcnow()
        self._ensure_env_instagram_connection(db)
        self._ensure_env_x_connection(db)
        due_query = (
            db.query(PlatformDelivery)
            .filter(PlatformDelivery.status.in_(["scheduled", "queued"]))
            .filter(PlatformDelivery.scheduled_for.is_not(None))
        )
        if not include_all_scheduled:
            due_query = due_query.filter(PlatformDelivery.scheduled_for <= current_time)
        due_deliveries = due_query.all()
        results: list[dict] = []
        failures: list[dict] = []

        for delivery in due_deliveries:
            draft = db.query(PostDraft).filter(PostDraft.id == delivery.draft_id).first()
            if not draft:
                delivery.status = "failed"
                delivery.error_message = "Draft missing"
                failures.append({"draft_id": delivery.draft_id, "platform": delivery.platform, "error_message": delivery.error_message})
                continue

            connection = db.query(PlatformConnection).filter(PlatformConnection.platform == delivery.platform).first()
            if not connection or not connection.is_active:
                delivery.status = "failed"
                delivery.error_message = f"{delivery.platform} not connected"
                failures.append({"draft_id": delivery.draft_id, "platform": delivery.platform, "error_message": delivery.error_message})
                continue

            connector_cls = CONNECTOR_REGISTRY.get(delivery.platform)
            if connector_cls is None:
                delivery.status = "failed"
                delivery.error_message = f"Unsupported platform: {delivery.platform}"
                failures.append({"draft_id": delivery.draft_id, "platform": delivery.platform, "error_message": delivery.error_message})
                continue

            delivery_payload = json.loads(delivery.payload_json or "{}")
            content = PublishContent(
                title=draft.title,
                caption=draft.caption,
                hashtags=draft.hashtags,
                media_path=draft.asset.file_path if draft.asset and draft.asset.file_path else None,
                scheduled_for=delivery.scheduled_for,
                quote_tweet_id=delivery_payload.get("quote_tweet_id") if delivery.platform == "x" else None,
                quote_tweet_url=delivery_payload.get("quote_tweet_url") if delivery.platform == "x" else None,
            )

            carousel_meta = delivery_payload.get("carousel") or {}
            carousel_draft_ids = carousel_meta.get("carousel_draft_ids") or []
            if delivery.platform != "instagram" or len(carousel_draft_ids) <= 1:
                carousel_draft_ids = []

            try:
                if delivery.platform == "instagram" and carousel_draft_ids:
                    carousel_drafts: list[PostDraft] = []
                    for draft_id in carousel_draft_ids:
                        item = db.query(PostDraft).filter(PostDraft.id == draft_id).first()
                        if not item or not item.asset:
                            raise InstagramOAuthError("Carousel draft missing asset")
                        carousel_drafts.append(item)
                    result, permalink = asyncio.run(self._publish_instagram_carousel(carousel_drafts, connection, content))
                elif delivery.platform == "instagram":
                    if not draft.asset or not draft.asset.file_path:
                        raise InstagramOAuthError("Instagram requires an image")
                    result, permalink = asyncio.run(self._publish_instagram(draft, connection, content))
                elif delivery.platform == "x":
                    result, permalink = asyncio.run(self._publish_x(draft, connection, content))
                else:
                    connector = connector_cls(token=connection.access_token)
                    result = connector.publish(content)
                    permalink = result.permalink
            except Exception as exc:
                delivery.status = "failed"
                delivery.error_message = str(exc)
                draft.status = PostStatus.failed
                failures.append({"draft_id": draft.id, "platform": delivery.platform, "error_message": delivery.error_message})
                continue

            delivery.status = result.status
            delivery.result_json = serialize_publish_result(result)
            delivery.error_message = None
            results.append(
                {
                    "draft_id": draft.id,
                    "platform": delivery.platform,
                    "status": result.status,
                    "permalink": permalink,
                    "details": result.details,
                }
            )

            sibling_statuses = [item.status for item in draft.deliveries if item.id != delivery.id]
            draft.status = PostStatus.published if all(status == "published" for status in sibling_statuses + [result.status]) else PostStatus.generated

        db.commit()
        return {"published": results, "failed": failures}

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
