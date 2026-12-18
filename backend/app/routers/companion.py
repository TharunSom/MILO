import base64
import binascii
import logging
import re

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db, get_session_factory
from app.models import ConversationTurn, Reminder, SemanticMemory, SeniorProfile
from app.schemas import (
    ChatRequest,
    ChatResponse,
    ConversationTurnOut,
    VoiceConverseJsonRequest,
    VoiceConverseResponse,
    VoiceSttJsonRequest,
    WalkthroughResponse,
)
from app.services.agent import run_milo_agent
from app.services.llm import ServiceNotConfiguredError
from app.services.memory import save_semantic_memory
from app.services.voice import synthesize_speech_bytes, transcribe_audio_bytes

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/companion", tags=["companion"])

_WAKE_PREFIX_RE = re.compile(
    r"^(?:(?:hey|hi|hello|ok|okay)\s+(?:milo|mylo|mailo|mila)|(?:ಹೇ|ಹಾಯ್|ನಮಸ್ಕಾರ|ಓಕೆ)\s*(?:ಮೈಲೋ|ಮಿಲೋ|ಮೈಲೊ))[\s,!?.:-]*",
    re.IGNORECASE,
)
_SLEEP_PHRASES = (
    "stop listening",
    "go to sleep",
    "bye milo",
    "goodbye milo",
    "good night milo",
    "ಮೈಲೋ ಸಾಕು",
    "ಸಾಕು ಮೈಲೋ",
    "ನಿಲ್ಲಿಸು ಮೈಲೋ",
    "ಬೈ ಮೈಲೋ",
)
_JOKE_KEYWORDS = ("joke", "funny", "make me laugh", "ತಮಾಷೆ", "ಹಾಸ್ಯ", "ನಗು")


class TTSRequest(BaseModel):
    text: str
    language: str = "en"


def _persist_voice_turn_and_memory_bg(
    turn_records: list[dict],
    senior_id: str,
    summary: str | None,
    category: str,
) -> None:
    factory = get_session_factory()
    if factory is None:
        return
    bg_db = factory()
    try:
        for rec in turn_records:
            bg_db.add(ConversationTurn(**rec))
        if turn_records:
            bg_db.commit()
        if summary:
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
    except Exception as exc:
        logger.exception("Companion chat failed")
        raise HTTPException(status_code=502, detail=f"AI companion temporarily unavailable: {exc}") from exc

    saved_category = str(result.pop("memory_category", "personal") or "personal")
    if result.get("memory_saved") and not result.get("safety_triggered"):
        background_tasks.add_task(
            _persist_voice_turn_and_memory_bg,
            [],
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
            "chat": (f"I'm right here listening, {name}! Ask me anything, check the weather, or tap Joke for a laugh.", "listen"),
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
        return await run_in_threadpool(
            transcribe_audio_bytes,
            raw,
            filename=audio.filename or "voice.m4a",
            language=language,
            is_wake_check=True,
        )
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


def _decode_audio_base64(raw_b64: str) -> bytes:
    cleaned = raw_b64.strip()
    if "," in cleaned and cleaned.startswith("data:"):
        cleaned = cleaned.split(",", 1)[1]
    try:
        audio_bytes = base64.b64decode(cleaned, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 audio payload") from exc
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio payload")
    return audio_bytes


async def _execute_voice_converse_turn(
    *,
    audio_bytes: bytes,
    filename: str,
    senior: SeniorProfile,
    lang: str,
    screen_context: str,
    background_tasks: BackgroundTasks,
    db: Session,
) -> VoiceConverseResponse:
    try:
        stt = await run_in_threadpool(
            transcribe_audio_bytes,
            audio_bytes,
            filename=filename or "voice.m4a",
            language=lang,
            is_wake_check=False,
        )
    except ServiceNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"STT failed: {exc}") from exc

    transcript = str(stt.get("text") or "").strip()
    if (
        not transcript
        or re.fullmatch(r"[\s\W_]+", transcript)
        or transcript.lower().strip(".!?") in ("you", "oh", "there", "uh", "um")
    ):
        return VoiceConverseResponse(transcript="", reply="", orb_expression="listen")

    lowered = transcript.lower()
    if any(phrase in lowered for phrase in _SLEEP_PHRASES):
        ack = (
            f"ಸರಿ {senior.preferred_name}, ನಾನು ಇಲ್ಲೇ ವಿಶ್ರಾಂತಿ ಪಡೆಯುತ್ತಿದ್ದೇನೆ. ಬೇಕಾದಾಗ ಹೇ ಮಿಲೋ ಎಂದು ಕರೆಯಿರಿ."
            if lang == "kn"
            else f"Okay {senior.preferred_name}, I'm resting here quietly—just say Hey Milo anytime you need me."
        )
        audio_b64: str | None = None
        try:
            mp3_bytes = await synthesize_speech_bytes(ack, lang)
            if mp3_bytes:
                audio_b64 = base64.b64encode(mp3_bytes).decode("ascii")
        except Exception as exc:
            logger.warning("Sleep ack TTS skipped: %s", exc)
        return VoiceConverseResponse(
            transcript=transcript,
            reply=ack,
            orb_expression="calm",
            is_sleep=True,
            audio_base64=audio_b64,
        )

    cleaned = _WAKE_PREFIX_RE.sub("", transcript).strip() or transcript
    is_joke_req = any(k in cleaned.lower() for k in _JOKE_KEYWORDS)

    try:
        result = await run_in_threadpool(
            run_milo_agent,
            db=db,
            senior=senior,
            user_message=cleaned,
            language=lang,
            screen_context=screen_context,
            request_joke=is_joke_req,
            defer_semantic_save=True,
            defer_turn_save=True,
        )
    except ServiceNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Companion chat failed")
        raise HTTPException(status_code=502, detail=f"AI companion temporarily unavailable: {exc}") from exc

    saved_category = str(result.pop("memory_category", "personal") or "personal")
    pending_turns = list(result.pop("pending_turn_records", []) or [])
    mem_to_save = (
        result["memory_saved"]
        if result.get("memory_saved") and not result.get("safety_triggered")
        else None
    )
    if pending_turns or mem_to_save:
        background_tasks.add_task(
            _persist_voice_turn_and_memory_bg,
            pending_turns,
            senior.id,
            mem_to_save,
            saved_category,
        )

    audio_b64 = None
    try:
        mp3_bytes = await synthesize_speech_bytes(result["reply"], lang)
        if mp3_bytes:
            audio_b64 = base64.b64encode(mp3_bytes).decode("ascii")
    except Exception as exc:
        logger.warning("Voice converse TTS fallback skipped: %s", exc)

    return VoiceConverseResponse(
        transcript=transcript,
        is_sleep=False,
        audio_base64=audio_b64,
        **result,
    )


@router.post("/voice/stt-json")
async def speech_to_text_json(payload: VoiceSttJsonRequest):
    raw = _decode_audio_base64(payload.audio_base64)
    try:
        return await run_in_threadpool(
            transcribe_audio_bytes,
            raw,
            filename=payload.filename or "voice.m4a",
            language=payload.language,
            is_wake_check=True,
        )
    except ServiceNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"STT failed: {exc}") from exc


@router.post("/voice/converse", response_model=VoiceConverseResponse)
async def voice_converse_turn(
    background_tasks: BackgroundTasks,
    audio: UploadFile = File(...),
    senior_id: str = Form(...),
    language: str | None = Form(default=None),
    screen_context: str = Form(default="chat"),
    db: Session = Depends(get_db),
):
    """Single-trip voice turn (multipart): Whisper STT -> Milo LLM -> ElevenLabs/Edge MP3 base64."""
    senior = db.get(SeniorProfile, senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    raw = await audio.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty audio upload")

    lang = language or senior.preferred_language or "en"
    return await _execute_voice_converse_turn(
        audio_bytes=raw,
        filename=audio.filename or "voice.m4a",
        senior=senior,
        lang=lang,
        screen_context=screen_context,
        background_tasks=background_tasks,
        db=db,
    )


@router.post("/voice/converse-json", response_model=VoiceConverseResponse)
async def voice_converse_turn_json(
    payload: VoiceConverseJsonRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Single-trip voice turn (JSON base64) resilient across Android/React Native & tunnels."""
    senior = db.get(SeniorProfile, payload.senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    raw = _decode_audio_base64(payload.audio_base64)
    lang = payload.language or senior.preferred_language or "en"
    return await _execute_voice_converse_turn(
        audio_bytes=raw,
        filename=payload.filename,
        senior=senior,
        lang=lang,
        screen_context=payload.screen_context,
        background_tasks=background_tasks,
        db=db,
    )
