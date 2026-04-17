import json
import shutil
from pathlib import Path

from app.core.config import settings


class LocalAssetStore:
    def save_generated_asset(self, source_path: str | Path, asset_name: str, metadata: dict) -> tuple[str, str]:
        target_dir = settings.asset_dir / asset_name
        target_dir.mkdir(parents=True, exist_ok=True)
        source = Path(source_path)
        target_file = target_dir / source.name
        shutil.copy2(source, target_file)
        metadata_path = target_dir / "metadata.json"
        metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return str(target_file), str(metadata_path)
