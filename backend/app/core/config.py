from pathlib import Path
from secrets import token_urlsafe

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
    public_app_url: str = "http://127.0.0.1:8000"
    instagram_client_id: str | None = None
    instagram_client_secret: str | None = None
    instagram_redirect_uri: str | None = None
    instagram_scopes_raw: str = "instagram_business_basic,instagram_business_content_publish"
    instagram_state_secret: str = token_urlsafe(24)
    instagram_access_token: str | None = None
    instagram_account_id: str | None = None
    instagram_account_label: str | None = None
    instagram_account_handle: str | None = None
    instagram_page_name: str | None = None
    x_access_token: str | None = None
    x_access_token_secret: str | None = None
    x_client_id: str | None = None
    x_client_secret: str | None = None
    x_consumer_key: str | None = None
    x_consumer_secret: str | None = None
    x_redirect_uri: str | None = None
    x_scopes_raw: str = "tweet.read tweet.write users.read offline.access"
    x_account_label: str | None = None
    x_account_handle: str | None = None
    cloudinary_cloud_name: str | None = None
    cloudinary_api_key: str | None = None
    cloudinary_api_secret: str | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        env_prefix="",
    )

    @property
    def comfy_social_allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.comfy_social_allowed_origins_raw.split(',') if origin.strip()]

    @property
    def instagram_scopes(self) -> list[str]:
        return [scope.strip() for scope in self.instagram_scopes_raw.split(',') if scope.strip()]

    @property
    def resolved_instagram_redirect_uri(self) -> str:
        return self.instagram_redirect_uri or f"{self.public_app_url.rstrip('/')}/api/platforms/instagram/callback"

    @property
    def x_scopes(self) -> list[str]:
        return [scope.strip() for scope in self.x_scopes_raw.split(' ') if scope.strip()]

    @property
    def resolved_x_redirect_uri(self) -> str:
        return self.x_redirect_uri or f"{self.public_app_url.rstrip('/')}/api/platforms/x/callback"


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
settings.asset_dir.mkdir(parents=True, exist_ok=True)
