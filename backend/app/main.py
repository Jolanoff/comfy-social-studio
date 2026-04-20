from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from sqlalchemy import text

from app.api.routes import health_router, router
from app.services.scheduler.service import draft_scheduler
from app.core.config import settings
from app.db.session import Base, engine

Base.metadata.create_all(bind=engine)

with engine.begin() as connection:
    post_draft_columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(post_drafts)").fetchall()}
    if "is_favorite" not in post_draft_columns:
        connection.execute(text("ALTER TABLE post_drafts ADD COLUMN is_favorite BOOLEAN DEFAULT 0"))

    existing_tables = {row[0] for row in connection.exec_driver_sql("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
    if "saved_characters" not in existing_tables:
        connection.execute(text("""
            CREATE TABLE saved_characters (
                id INTEGER PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                prompt_id INTEGER,
                preview_asset_id INTEGER,
                preview_image_path VARCHAR(500),
                positive_prompt TEXT NOT NULL,
                negative_prompt TEXT,
                notes TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(prompt_id) REFERENCES prompts (id),
                FOREIGN KEY(preview_asset_id) REFERENCES generated_assets (id)
            )
        """))
    else:
        saved_character_columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(saved_characters)").fetchall()}
        if "preview_image_path" not in saved_character_columns:
            connection.execute(text("ALTER TABLE saved_characters ADD COLUMN preview_image_path VARCHAR(500)"))

    if "platform_connections" not in existing_tables:
        connection.execute(text("""
            CREATE TABLE platform_connections (
                id INTEGER PRIMARY KEY,
                platform VARCHAR(50) NOT NULL UNIQUE,
                account_label VARCHAR(255),
                account_handle VARCHAR(255),
                access_token TEXT,
                refresh_token TEXT,
                metadata_json TEXT DEFAULT '{}',
                is_active BOOLEAN DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """))

    post_draft_columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(post_drafts)").fetchall()}
    if "requires_review" not in post_draft_columns:
        connection.execute(text("ALTER TABLE post_drafts ADD COLUMN requires_review BOOLEAN DEFAULT 1"))

app = FastAPI(title="Comfy Social Studio API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.comfy_social_allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-API-Key"],
)

settings.asset_dir.mkdir(parents=True, exist_ok=True)
app.mount("/assets", StaticFiles(directory=str(settings.asset_dir)), name="assets")

app.include_router(health_router, prefix="/api")
app.include_router(router, prefix="/api")

draft_scheduler.start()
