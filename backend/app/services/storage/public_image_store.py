from __future__ import annotations

from pathlib import Path

import httpx

from app.core.config import settings


class PublicImageUploadError(RuntimeError):
    pass


class PublicImageStore:
    async def upload_cloudinary(self, file_path: str | Path) -> dict:
        if not settings.cloudinary_cloud_name or not settings.cloudinary_api_key or not settings.cloudinary_api_secret:
            raise PublicImageUploadError("Cloudinary credentials are not configured")

        path = Path(file_path)
        if not path.exists():
            raise PublicImageUploadError("Image file not found for upload")

        endpoint = f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/upload"
        auth = (settings.cloudinary_api_key, settings.cloudinary_api_secret)

        async with httpx.AsyncClient(timeout=60, auth=auth) as client:
            with path.open("rb") as handle:
                response = await client.post(
                    endpoint,
                    data={"folder": "comfy-social-studio"},
                    files={"file": (path.name, handle)},
                )
            response.raise_for_status()
            payload = response.json()

        secure_url = payload.get("secure_url") or payload.get("url")
        if not secure_url:
            raise PublicImageUploadError("Cloudinary did not return a public URL")
        return {
            "provider": "cloudinary",
            "link": secure_url,
            "public_id": payload.get("public_id"),
            "asset_id": payload.get("asset_id"),
            "version": payload.get("version"),
        }

    async def delete_cloudinary(self, public_id: str | None) -> None:
        if not public_id:
            return
        if not settings.cloudinary_cloud_name or not settings.cloudinary_api_key or not settings.cloudinary_api_secret:
            return

        endpoint = f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/destroy"
        auth = (settings.cloudinary_api_key, settings.cloudinary_api_secret)
        async with httpx.AsyncClient(timeout=60, auth=auth) as client:
            response = await client.post(endpoint, data={"public_id": public_id})
            response.raise_for_status()


public_image_store = PublicImageStore()
