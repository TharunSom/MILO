from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db, get_session_factory
from app.models import ConversationTurn, Reminder, SemanticMemory, SeniorProfile
from app.schemas import ChatRequest, ChatResponse, ConversationTurnOut, WalkthroughResponse
from app.services.agent import run_milo_agent
from app.services.llm import ServiceNotConfiguredError
from app.services.memory import save_semantic_memory
from app.services.voice import synthesize_speech_bytes, transcribe_audio_bytes

router = APIRouter(prefix="/api/companion", tags=["companion"])


class TTSRequest(BaseModel):
    text: str
    language: str = "en"


def _persist_semantic_memory_bg(senior_id: str, summary: str, category: str) -> None:
    factory = get_session_factory()
    if factory is None:
        return
    bg_db = factory()
    try:
        save_semantic_memory(
            db=bg_db,
            senior_id=senior_id,
            summary=summary,
            category=category,
            importance=4,
        )
    except Exception:
        bg_db.rollback()
    finally:
        bg_db.close()


@router.post("/chat", response_model=ChatResponse)
def chat_with_milo(
    payload: ChatRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    senior = db.get(SeniorProfile, payload.senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    lang = payload.language or senior.preferred_language or "en"
    try:
        result = run_milo_agent(
            db=db,
            senior=senior,
            user_message=payload.message,
            language=lang,
            screen_context=payload.screen_context,
            request_joke=payload.request_joke,
            defer_semantic_save=True,
        )
    except ServiceNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    saved_category = str(result.pop("memory_category", "personal") or "personal")
    if result.get("memory_saved") and not result.get("safety_triggered"):
        background_tasks.add_task(
            _persist_semantic_memory_bg,
            senior.id,
            result["memory_saved"],
            saved_category,
        )

    return ChatResponse(**result)


@router.get("/history/{senior_id}", response_model=list[ConversationTurnOut])
def get_chat_history(senior_id: str, limit: int = 40, db: Session = Depends(get_db)):
    stmt = (
        select(ConversationTurn)
        .where(ConversationTurn.senior_id == senior_id)
        .order_by(ConversationTurn.created_at.desc())
        .limit(limit)
    )
    rows = list(db.execute(stmt).scalars().all())
    rows.reverse()
    return rows


@router.get("/memories/{senior_id}")
def list_semantic_memories(senior_id: str, db: Session = Depends(get_db)):
    rows = list(
        db.execute(
            select(SemanticMemory)
            .where(SemanticMemory.senior_id == senior_id)
            .order_by(SemanticMemory.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": m.id,
            "category": m.category,
            "summary": m.summary,
            "importance": m.importance,
            "created_at": m.created_at,
        }
        for m in rows
    ]


@router.delete("/memories/{memory_id}")
def delete_semantic_memory(memory_id: str, db: Session = Depends(get_db)):
    mem = db.get(SemanticMemory, memory_id)
    if mem is None:
        raise HTTPException(status_code=404, detail="Memory not found")
    db.delete(mem)
    db.commit()
    return {"deleted": True}


@router.get("/walkthrough/{senior_id}", response_model=WalkthroughResponse)
def get_screen_walkthrough(
    senior_id: str,
    screen: str = "home",
    language: str | None = None,
    db: Session = Depends(get_db),
):
    senior = db.get(SeniorProfile, senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    lang = language or senior.preferred_language or "en"
    name = senior.preferred_name

    pending_reminders = len(
        list(
            db.execute(
                select(Reminder)
                .where(Reminder.senior_id == senior_id)
                .where(Reminder.is_active.is_(True))
                .where(Reminder.last_completed_at.is_(None))
            )
            .scalars()
            .all()
        )
    )

    if lang == "kn":
        scripts = {
            "home": (f"ನಮಸ್ಕಾರ {name}! ನಾನು ಮೈಲೋ. ಮಾತನಾಡಲು, ತಮಾಷೆ ಕೇಳಲು ಅಥವಾ ದೈನಂದಿನ ಚೆಕ್-ಇನ್ ಮಾಡಲು ಒತ್ತಿ.", "hop"),
            "chat": (f"{name}, ನಾನು ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ! ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಮಾತನಾಡಿ, ಅಥವಾ ತಮಾಷೆ ಕೇಳಿ.", "listen"),
            "checkin": (f"ಬನ್ನಿ {name}, ಇಂದಿನ ನಿದ್ದೆ ಮತ್ತು ಮನಸ್ಥಿತಿ ಹೇಗಿದೆ ಎಂದು ತಿಳಿಸಿ.", "hop"),
            "memories": (f"ಇದು ನಿಮ್ಮ ನೆನಪುಗಳ ಪುಸ್ತಕ {name}. ನಿಮ್ಮ ಅನುಮತಿಯೊಂದಿಗೆ ಮಾತ್ರ ಕುಟುಂಬದವರಿಗೆ ಕಾಣಿಸುತ್ತದೆ.", "calm"),
            "puzzles": (f"ಬನ್ನಿ {name}! ಒಗಟಿನ ಆಟ ಆಡೋಣ—ಪ್ರತಿ ಸರಿಯಾದ ಉತ್ತರಕ್ಕೂ ನಾನು ಸಂಭ್ರಮಿಸುತ್ತೇನೆ!", "laugh"),
            "relax": (f"ವಿಶ್ರಾಂತಿ ಸಮಯ {name}. ಶಾಂತ ಸಂಗೀತ ಅಥವಾ ಪುಸ್ತಕವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ.", "calm"),
            "you": (f"ಇಲ್ಲಿ ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಮತ್ತು ಗೌಪ್ಯತೆ ಅನುಮತಿಗಳನ್ನು ಬದಲಾಯಿಸಬಹುದು {name}.", "calm"),
        }
    else:
        rem_note = (
            f" You have {pending_reminders} reminder(s) scheduled today."
            if pending_reminders
            else ""
        )
        scripts = {
            "home": (f"Hi {name}! I walked right in with you. Tap Talk to Milo, tell me a joke, or check your day.{rem_note}", "hop"),
            "chat": (f"I'm right here listening, {name}! Share anything on your mind, or tap Tell Joke for a robot laugh.", "listen"),
            "checkin": (f"Hopped over to Check-in, {name}! Let's gently log how you feel and how you slept last night.", "hop"),
            "memories": (f"Welcome to Memory Lane, {name}. Only the stories you approve are shared with family.", "calm"),
            "puzzles": (f"Mind warm-up time, {name}! Pick any puzzle—I'll cheer you on and crack jokes while we play!", "laugh"),
            "relax": (f"Let's unwind, {name}. Pick calming sleep audio, check your reminders, or browse book ideas.", "calm"),
            "you": (f"Here you control everything, {name}—your language, response length, and caregiver sharing consent.", "calm"),
        }

    text, expr = scripts.get(screen, scripts["home"])
    return WalkthroughResponse(
        screen=screen,
        guidance=text,
        orb_expression=expr,  # type: ignore[arg-type]
        language=lang,
    )


@router.post("/voice/stt")
async def speech_to_text(
    audio: UploadFile = File(...),
    language: str | None = Form(default=None),
):
    raw = await audio.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty audio upload")
    try:
        return transcribe_audio_bytes(raw, filename=audio.filename or "voice.m4a", language=language)
    except ServiceNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"STT failed: {exc}") from exc


@router.post("/voice/tts")
async def text_to_speech(payload: TTSRequest):
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="Text is required")
    try:
        mp3_bytes = await synthesize_speech_bytes(payload.text, payload.language)
        return Response(content=mp3_bytes, media_type="audio/mpeg")
    except ServiceNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"TTS failed: {exc}") from exc
