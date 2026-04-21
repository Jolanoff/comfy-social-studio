from __future__ import annotations

from pathlib import Path

import httpx

from app.core.config import settings


class PublicImageUploadError(RuntimeError):
    pass


class PublicImageStore:
    async def upload_imgur(self, file_path: str | Path) -> dict:
        if not settings.imgur_client_id:
            raise PublicImageUploadError("Imgur client id is not configured")

        path = Path(file_path)
        if not path.exists():
            raise PublicImageUploadError("Image file not found for upload")

        async with httpx.AsyncClient(timeout=60) as client:
            with path.open("rb") as handle:
                response = await client.post(
                    "https://api.imgur.com/3/image",
                    headers={"Authorization": f"Client-ID {settings.imgur_client_id}"},
                    files={"image": (path.name, handle)},
                )
            response.raise_for_status()
            payload = response.json()

        data = payload.get("data") or {}
        link = data.get("link")
        if not link:
            raise PublicImageUploadError("Imgur did not return a public link")
        return {
            "provider": "imgur",
            "link": link,
            "deletehash": data.get("deletehash"),
            "id": data.get("id"),
        }


public_image_store = PublicImageStore()
