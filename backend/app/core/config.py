from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Comfy Social Studio"
    app_env: str = "development"
    base_dir: Path = Path(__file__).resolve().parents[3]
    data_dir: Path = base_dir / "data"
    asset_dir: Path = data_dir / "assets"
    workflow_dir: Path = base_dir / "examples" / "workflows"
    database_url: str = f"sqlite:///{(base_dir / 'data' / 'comfy_social_studio.db').as_posix()}"
    comfyui_base_url: str = "http://127.0.0.1:8188"
    default_tone: str = "aesthetic"
    scheduler_timezone: str = "Europe/Amsterdam"
    llm_provider: str = "mock"
    llm_model: str = "draft-captioner-v1"
    comfy_social_api_key: str | None = None
    comfy_social_allowed_origins_raw: str = "http://127.0.0.1:4173,http://localhost:4173"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        env_prefix="",
    )

    @property
    def comfy_social_allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.comfy_social_allowed_origins_raw.split(',') if origin.strip()]


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
settings.asset_dir.mkdir(parents=True, exist_ok=True)
