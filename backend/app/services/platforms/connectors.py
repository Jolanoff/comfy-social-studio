from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Protocol

from app.core.config import settings


@dataclass
class ConnectionStatus:
    platform: str
    connected: bool
    account_label: str | None = None
    account_handle: str | None = None
    last_synced_at: str | None = None
    message: str | None = None
    source: str | None = None


@dataclass
class PublishContent:
    title: str
    caption: str
    hashtags: str
    media_path: str | None = None
    scheduled_for: datetime | None = None
    quote_tweet_id: str | None = None
    quote_tweet_url: str | None = None


@dataclass
class PublishResult:
    external_id: str
    published_at: str
    status: str
    permalink: str | None = None
    details: dict | None = None


class PlatformConnector(Protocol):
    platform_name: str
    display_name: str

    def status(self) -> ConnectionStatus: ...
    def connect(self) -> ConnectionStatus: ...
    def disconnect(self) -> ConnectionStatus: ...
    def build_payload(self, content: PublishContent) -> dict: ...
    def publish(self, content: PublishContent) -> PublishResult: ...


class BaseConnector:
    platform_name = "generic"
    display_name = "Generic"

    def __init__(self, token: str | None = None):
        self.token = token

    def status(self) -> ConnectionStatus:
        return ConnectionStatus(platform=self.platform_name, connected=bool(self.token))

    def connect(self) -> ConnectionStatus:
        return ConnectionStatus(
            platform=self.platform_name,
            connected=True,
            account_label=f"{self.display_name} Creator",
            account_handle=f"@{self.platform_name}_studio",
            last_synced_at=datetime.utcnow().isoformat(),
            message=f"{self.display_name} connector linked in demo mode.",
        )

    def disconnect(self) -> ConnectionStatus:
        return ConnectionStatus(platform=self.platform_name, connected=False, message=f"{self.display_name} disconnected")

    def build_payload(self, content: PublishContent) -> dict:
        return {
            "platform": self.platform_name,
            "title": content.title,
            "caption": content.caption,
            "hashtags": content.hashtags,
            "media_path": content.media_path,
            "scheduled_for": content.scheduled_for.isoformat() if content.scheduled_for else None,
            "quote_tweet_id": content.quote_tweet_id,
            "quote_tweet_url": content.quote_tweet_url,
        }

    def publish(self, content: PublishContent) -> PublishResult:
        payload = self.build_payload(content)
        media_name = Path(content.media_path).name if content.media_path else None
        external_id = f"{self.platform_name}-{int(datetime.utcnow().timestamp())}"
        return PublishResult(
            external_id=external_id,
            published_at=datetime.utcnow().isoformat(),
            status="published",
            permalink=f"https://example.com/{self.platform_name}/{external_id}",
            details={"payload": payload, "media_name": media_name, "mode": "demo"},
        )


class InstagramConnector(BaseConnector):
    platform_name = "instagram"
    display_name = "Instagram"

    def status(self) -> ConnectionStatus:
        oauth_configured = bool(settings.instagram_client_id and settings.instagram_client_secret)
        env_token_configured = bool(settings.instagram_access_token and settings.instagram_account_id)
        connected = bool(self.token)
        if not oauth_configured and not env_token_configured:
            return ConnectionStatus(
                platform=self.platform_name,
                connected=False,
                message="Instagram is not configured on the backend",
            )
        return ConnectionStatus(
            platform=self.platform_name,
            connected=connected,
            account_label="Instagram Business",
            account_handle="@connected.account" if connected else None,
            last_synced_at=datetime.utcnow().isoformat() if connected else None,
            message="Ready for scheduled publishing" if connected else "Connect Instagram to enable publishing",
            source="env" if env_token_configured else "oauth",
        )

    def build_payload(self, content: PublishContent) -> dict:
        return {
            **super().build_payload(content),
            "caption_text": "\n\n".join(part for part in [content.caption.strip(), content.hashtags.strip()] if part.strip()),
            "media_type": "image",
        }


class XConnector(BaseConnector):
    platform_name = "x"
    display_name = "X"

    def status(self) -> ConnectionStatus:
        oauth_configured = bool(settings.x_client_id)
        env_token_configured = bool(settings.x_access_token)
        env_oauth1_configured = bool(
            settings.x_consumer_key and settings.x_consumer_secret and settings.x_access_token and settings.x_access_token_secret
        )
        connected = bool(self.token)
        if not env_token_configured and not env_oauth1_configured and not oauth_configured:
            return ConnectionStatus(
                platform=self.platform_name,
                connected=False,
                message="X is not configured on the backend",
            )
        return ConnectionStatus(
            platform=self.platform_name,
            connected=connected,
            account_label=settings.x_account_label or "X account",
            account_handle=settings.x_account_handle if connected else None,
            last_synced_at=datetime.utcnow().isoformat() if connected else None,
            message="Ready for scheduled posting" if connected else "Connect X to enable posting",
            source="env-oauth1" if env_oauth1_configured else ("env" if env_token_configured else "oauth"),
        )


class TikTokConnector(BaseConnector):
    platform_name = "tiktok"
    display_name = "TikTok"


CONNECTOR_REGISTRY: dict[str, type[BaseConnector]] = {
    "instagram": InstagramConnector,
    "x": XConnector,
    "tiktok": TikTokConnector,
}


def serialize_connection_status(status: ConnectionStatus) -> dict:
    return asdict(status)


def serialize_publish_result(result: PublishResult) -> str:
    return json.dumps(asdict(result))
