import json
import shutil
import asyncio
from pathlib import Path

from app.core.config import settings
from app.services.storage.public_image_store import public_image_store


class LocalAssetStore:
    """Handles local asset persistence and cleanup for generated drafts."""

    def save_generated_asset(self, source_path: str | Path, asset_name: str, metadata: dict) -> tuple[str, str]:
        target_dir = settings.asset_dir / asset_name
        target_dir.mkdir(parents=True, exist_ok=True)
        source = Path(source_path)
        target_file = target_dir / source.name
        shutil.copy2(source, target_file)
        metadata_path = target_dir / "metadata.json"
        metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return str(target_file), str(metadata_path)

    def save_uploaded_file(self, source_path: str | Path, asset_name: str) -> str:
        target_dir = settings.asset_dir / asset_name
        target_dir.mkdir(parents=True, exist_ok=True)
        source = Path(source_path)
        target_file = target_dir / source.name
        shutil.copy2(source, target_file)
        return str(target_file)

    def delete_generated_asset(self, file_path: str | Path | None, metadata: dict | None = None) -> None:
        """Remove the stored asset directory and any downloaded Comfy file linked to it."""
        metadata = metadata or {}
        asset_file = Path(file_path) if file_path else None
        asset_dir = asset_file.parent if asset_file else None

        downloaded_to = metadata.get("comfy", {}).get("downloaded_to") or metadata.get("downloaded_to")
        if downloaded_to:
            download_path = Path(downloaded_to)
            if download_path.exists():
                download_path.unlink()

        public_image = metadata.get("public_image") or {}
        public_id = public_image.get("public_id")
        if public_id:
            try:
                asyncio.run(public_image_store.delete_cloudinary(public_id))
            except RuntimeError:
                pass

        if asset_dir and asset_dir.exists() and asset_dir.is_dir():
            shutil.rmtree(asset_dir, ignore_errors=True)
