import json
import logging
from typing import Any
from google import genai
from google.genai import types
from groq import Groq

from app.config import get_settings

logger = logging.getLogger(__name__)


class ServiceNotConfiguredError(RuntimeError):
    """Raised when a required external AI/voice API key is missing."""


def get_gemini_client() -> genai.Client | None:
    settings = get_settings()
    if not settings.gemini_api_key.strip():
        return None
    return genai.Client(api_key=settings.gemini_api_key.strip())


def get_groq_client() -> Groq | None:
    settings = get_settings()
    if not settings.groq_api_key.strip():
        return None
    return Groq(api_key=settings.groq_api_key.strip())


_GROQ_CHAT_MODELS = ("openai/gpt-oss-120b", "openai/gpt-oss-20b")


def embed_text(text: str) -> list[float] | None:
    """Generate a 768-dim embedding via Gemini for pgvector semantic memory."""
    client = get_gemini_client()
    if client is None or not text.strip():
        return None
    settings = get_settings()
    try:
        res = client.models.embed_content(
            model=settings.gemini_embedding_model,
            contents=text.strip(),
            config=types.EmbedContentConfig(
                output_dimensionality=768,
                http_options=types.HttpOptions(timeout=8000),
            ),
        )
        if res.embeddings and res.embeddings[0].values:
            return list(res.embeddings[0].values)
    except Exception as exc:
        logger.warning("Gemini embedding failed: %s", exc)
    return None


def _call_gemini(
    gemini: genai.Client,
    model_name: str,
    system_prompt: str,
    user_prompt: str,
    *,
    temperature: float,
    json_mode: bool,
    timeout_ms: int = 12000,
) -> str:
    """Invoke a Gemini model with low-latency thinking config and per-call timeout."""
    base_kwargs: dict[str, Any] = {
        "system_instruction": system_prompt,
        "temperature": temperature,
        "http_options": types.HttpOptions(timeout=timeout_ms),
    }
    if json_mode:
        base_kwargs["response_mime_type"] = "application/json"

    try:
        response = gemini.models.generate_content(
            model=model_name,
            contents=user_prompt,
            config=types.GenerateContentConfig(
                **base_kwargs,
                thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
            ),
        )
        return (response.text or "").strip()
    except Exception as exc:
        if "thinking" in str(exc).lower():
            response = gemini.models.generate_content(
                model=model_name,
                contents=user_prompt,
                config=types.GenerateContentConfig(**base_kwargs),
            )
            return (response.text or "").strip()
        raise


def _call_groq(
    groq_client: Groq,
    system_prompt: str,
    user_prompt: str,
    *,
    temperature: float,
    json_mode: bool,
) -> str:
    """Invoke Groq chat models as a sub-second reliability fallback."""
    last_exc: Exception | None = None
    for model_name in _GROQ_CHAT_MODELS:
        try:
            kwargs: dict[str, Any] = {
                "model": model_name,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": temperature,
                "timeout": 12.0,
            }
            if json_mode:
                kwargs["response_format"] = {"type": "json_object"}
            completion = groq_client.chat.completions.create(**kwargs)
            txt = (completion.choices[0].message.content or "").strip()
            if txt:
                return txt
        except Exception as exc:
            logger.warning("Groq model %s failed, trying next: %s", model_name, exc)
            last_exc = exc
    if last_exc is not None:
        raise last_exc
    return ""


def generate_structured_json(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    """Generate structured JSON using Gemini Hydrogen -> 3.5 Flash Lite -> 3.5 Flash -> Groq."""
    settings = get_settings()
    gemini = get_gemini_client()

    if gemini is not None:
        last_exc: Exception | None = None
        for model_name in settings.gemini_model_chain:
            try:
                raw_text = _call_gemini(
                    gemini,
                    model_name,
                    system_prompt,
                    user_prompt,
                    temperature=0.75,
                    json_mode=True,
                )
                if raw_text:
                    return _parse_json_safe(raw_text)
            except Exception as exc:
                logger.warning("Gemini model %s failed, trying next fallback: %s", model_name, exc)
                last_exc = exc

        if get_groq_client() is None and last_exc is not None:
            raise last_exc

    groq_client = get_groq_client()
    if groq_client is not None:
        raw_text = _call_groq(
            groq_client,
            system_prompt,
            user_prompt,
            temperature=0.75,
            json_mode=True,
        )
        return _parse_json_safe(raw_text)

    raise ServiceNotConfiguredError(
        "No LLM key configured. Add GEMINI_API_KEY (or GROQ_API_KEY) to backend/.env."
    )


def generate_short_text(system_prompt: str, user_prompt: str) -> str:
    """Generate concise plain text using fast Gemini lite -> Hydrogen -> Groq fallback."""
    settings = get_settings()
    gemini = get_gemini_client()
    if gemini is not None:
        chain = settings.gemini_model_chain
        # Prefer flash-lite first for ultra-short prompts while keeping Hydrogen close behind.
        lite_first = [m for m in chain if "lite" in m] + [m for m in chain if "lite" not in m]
        last_exc: Exception | None = None
        for model_name in lite_first:
            try:
                txt = _call_gemini(
                    gemini,
                    model_name,
                    system_prompt,
                    user_prompt,
                    temperature=0.65,
                    json_mode=False,
                    timeout_ms=10000,
                )
                if txt:
                    return txt
            except Exception as exc:
                logger.warning("Gemini fast model %s failed: %s", model_name, exc)
                last_exc = exc
        if get_groq_client() is None and last_exc is not None:
            raise last_exc

    groq_client = get_groq_client()
    if groq_client is not None:
        return _call_groq(
            groq_client,
            system_prompt,
            user_prompt,
            temperature=0.65,
            json_mode=False,
        )

    raise ServiceNotConfiguredError(
        "No LLM key configured. Add GEMINI_API_KEY (or GROQ_API_KEY) to backend/.env."
    )


def _parse_json_safe(raw: str) -> dict[str, Any]:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    return {"reply": raw}
