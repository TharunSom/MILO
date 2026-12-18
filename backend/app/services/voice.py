import asyncio
import io
import logging
from weakref import WeakKeyDictionary
import edge_tts
import httpx

from app.config import get_settings
from app.services.llm import ServiceNotConfiguredError, get_groq_client

logger = logging.getLogger(__name__)
_tts_clients_by_loop: WeakKeyDictionary[asyncio.AbstractEventLoop, httpx.AsyncClient] = WeakKeyDictionary()


def _get_tts_http_client() -> httpx.AsyncClient:
    """Reuse a persistent HTTP/2+TLS client bound cleanly to the active event loop."""
    loop = asyncio.get_running_loop()
    client = _tts_clients_by_loop.get(loop)
    if client is None or client.is_closed:
        client = httpx.AsyncClient(timeout=20.0)
        _tts_clients_by_loop[loop] = client
    return client


def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "voice.m4a",
    language: str | None = None,
) -> dict[str, str]:
    """Transcribe senior voice audio via Groq Whisper (supports English & Kannada)."""
    client = get_groq_client()
    if client is None:
        raise ServiceNotConfiguredError(
            "Speech-to-text requires GROQ_API_KEY in backend/.env."
        )

    settings = get_settings()
    file_obj = io.BytesIO(audio_bytes)
    file_obj.name = filename or "voice.m4a"

    kwargs: dict = {
        "file": (file_obj.name, audio_bytes),
        "model": settings.groq_stt_model,
        "response_format": "verbose_json",
    }
    if language in ("en", "kn"):
        kwargs["language"] = language

    transcription = client.audio.transcriptions.create(**kwargs)
    text = getattr(transcription, "text", "") or ""
    detected_lang = getattr(transcription, "language", None) or (language or "en")
    return {
        "text": text.strip(),
        "detected_language": str(detected_lang),
    }


async def _synthesize_with_edge_tts(text: str, language: str = "en") -> bytes:
    """Fallback natural neural voice (supports Indian English & Kannada) if ElevenLabs is unavailable."""
    voice = "kn-IN-SapnaNeural" if language == "kn" else "en-IN-NeerjaExpressiveNeural"
    communicate = edge_tts.Communicate(text, voice)
    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            chunks.append(chunk["data"])
    audio = b"".join(chunks)
    if not audio:
        raise RuntimeError("Fallback neural TTS returned empty audio.")
    return audio


async def synthesize_speech_bytes(text: str, language: str = "en") -> bytes:
    """Convert Milo's reply to warm near-human audio via ElevenLabs primary, with Neural fallback."""
    settings = get_settings()
    api_key = settings.elevenlabs_api_key.strip()

    if api_key:
        if language == "kn":
            voice_id = settings.elevenlabs_kannada_voice_id.strip() or "GZ06CDMlnfEWHVD8qkrc"
            model_id = settings.elevenlabs_kannada_model_id.strip() or "eleven_v3"
            query = "?output_format=mp3_22050_32"
        else:
            voice_id = settings.elevenlabs_voice_id.strip() or "qXpMhyvQqiRxWQs4qSSB"
            model_id = settings.elevenlabs_model_id.strip() or "eleven_flash_v2_5"
            query = "?optimize_streaming_latency=4&output_format=mp3_22050_32"
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}{query}"
        headers = {
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        }
        payload = {
            "text": text,
            "model_id": model_id,
            "voice_settings": {
                "stability": 0.48,
                "similarity_boost": 0.78,
                "style": 0.35,
                "use_speaker_boost": True,
            },
        }
        try:
            client = _get_tts_http_client()
            response = await client.post(url, headers=headers, json=payload)
            if response.status_code < 400 and response.content:
                return response.content
            logger.warning(
                "ElevenLabs TTS returned %s (%s); falling back to Neural TTS.",
                response.status_code,
                response.text[:200],
            )
        except Exception as exc:
            logger.warning("ElevenLabs TTS request failed (%s); falling back to Neural TTS.", exc)

    return await _synthesize_with_edge_tts(text, language)
