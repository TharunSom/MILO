from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.config import get_settings
from app.database import get_session_factory, init_db
from app.routers import (
    caregiver,
    companion,
    memories,
    profiles,
    puzzles,
    reminders,
    wellbeing,
)
from app.services.scheduler import start_scheduler, stop_scheduler

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if get_session_factory() is None:
        init_db()
    start_scheduler()
    yield
    stop_scheduler()


settings = get_settings()
app = FastAPI(
    title="MILO AI Companion & Wellbeing API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profiles.router)
app.include_router(companion.router)
app.include_router(wellbeing.router)
app.include_router(memories.router)
app.include_router(puzzles.router)
app.include_router(reminders.router)
app.include_router(caregiver.router)


@app.get("/health")
def health_check():
    cfg = get_settings()
    return {
        "status": "ok",
        "service": "MILO Backend",
        "configured": {
            "database": bool(cfg.normalized_database_url),
            "gemini": bool(cfg.gemini_api_key.strip()),
            "groq_stt": bool(cfg.groq_api_key.strip()),
            "elevenlabs_tts": bool(cfg.elevenlabs_api_key.strip()),
        },
    }


def resolve_static_web_dir() -> Path | None:
    """Locate exported Expo Web bundle (`index.html`) for single-URL hosting."""
    candidates: list[Path] = []
    env_dir = os.getenv("STATIC_WEB_DIR", "").strip()
    if env_dir:
        candidates.append(Path(env_dir))
    backend_root = Path(__file__).resolve().parent.parent
    candidates.append(backend_root / "static_web")
    candidates.append(backend_root.parent / "mobile" / "dist")
    for candidate in candidates:
        if candidate.is_dir() and (candidate / "index.html").is_file():
            return candidate.resolve()
    return None


def _serve_spa_path(full_path: str):
    cleaned = full_path.lstrip("/")
    if (
        cleaned == "api"
        or cleaned.startswith("api/")
        or cleaned in {"health", "docs", "redoc", "openapi.json"}
    ):
        raise HTTPException(status_code=404, detail="Not found")

    web_dir = resolve_static_web_dir()
    if web_dir is None:
        if not cleaned:
            return JSONResponse({"status": "ok", "service": "MILO Backend", "docs": "/docs"})
        raise HTTPException(status_code=404, detail="Frontend web bundle not built")

    if cleaned:
        candidate = (web_dir / cleaned).resolve()
        if candidate.is_relative_to(web_dir) and candidate.is_file():
            headers = (
                {"Cache-Control": "public, max-age=31536000, immutable"}
                if cleaned.startswith("_expo/") or cleaned.startswith("assets/")
                else {"Cache-Control": "no-cache"}
            )
            return FileResponse(candidate, headers=headers)
        html_candidate = (web_dir / f"{cleaned}.html").resolve()
        if html_candidate.is_relative_to(web_dir) and html_candidate.is_file():
            return FileResponse(html_candidate, headers={"Cache-Control": "no-cache"})

    return FileResponse(web_dir / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/", include_in_schema=False)
def serve_web_root():
    return _serve_spa_path("")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_web_spa(full_path: str):
    return _serve_spa_path(full_path)
