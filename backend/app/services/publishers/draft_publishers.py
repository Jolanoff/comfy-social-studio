import json
from dataclasses import asdict, dataclass


@dataclass
class DraftPayload:
    platform: str
    title: str
    caption: str
    hashtags: str
    media_path: str
    status: str = "draft"


class DraftPublisher:
    platform_name = "generic"

    def build_payload(self, *, title: str, caption: str, hashtags: str, media_path: str) -> DraftPayload:
        return DraftPayload(
            platform=self.platform_name,
            title=title,
            caption=caption,
            hashtags=hashtags,
            media_path=media_path,
        )

    def serialize(self, payload: DraftPayload) -> str:
        return json.dumps(asdict(payload), indent=2)


class XDraftPublisher(DraftPublisher):
    platform_name = "x"


class InstagramDraftPublisher(DraftPublisher):
    platform_name = "instagram"


class CivitaiDraftPublisher(DraftPublisher):
    platform_name = "civitai"


class PinterestDraftPublisher(DraftPublisher):
    platform_name = "pinterest"


PUBLISHER_MAP = {
    "x": XDraftPublisher,
    "instagram": InstagramDraftPublisher,
    "civitai": CivitaiDraftPublisher,
    "pinterest": PinterestDraftPublisher,
}
