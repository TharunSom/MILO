from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
