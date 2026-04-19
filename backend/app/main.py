from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from sqlalchemy import text

from app.api.routes import health_router, router
from app.core.config import settings
from app.db.session import Base, engine

Base.metadata.create_all(bind=engine)

with engine.begin() as connection:
    columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(post_drafts)").fetchall()}
    if "is_favorite" not in columns:
        connection.execute(text("ALTER TABLE post_drafts ADD COLUMN is_favorite BOOLEAN DEFAULT 0"))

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
