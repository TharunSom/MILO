import json
import logging
import time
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
_MODEL_COOLDOWN_UNTIL: dict[str, float] = {}


def _is_model_ready(model_name: str) -> bool:
    until = _MODEL_COOLDOWN_UNTIL.get(model_name, 0.0)
    return time.monotonic() >= until


def _mark_model_cooldown(model_name: str, exc: Exception) -> None:
    msg = str(exc)
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
        _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + 600.0
    elif any(code in msg for code in ("503", "504", "UNAVAILABLE", "DEADLINE_EXCEEDED")):
        _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + 45.0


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
                http_options=types.HttpOptions(timeout=10000),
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
    safe_timeout_ms = max(10500, timeout_ms)
    base_kwargs: dict[str, Any] = {
        "system_instruction": system_prompt,
        "temperature": temperature,
        "http_options": types.HttpOptions(timeout=safe_timeout_ms),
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


def _generate_with_chain(
    system_prompt: str,
    user_prompt: str,
    *,
    gemini_chain: list[str],
    temperature: float,
    json_mode: bool,
    timeout_ms: int = 12000,
) -> str:
    """Try fast Gemini models -> Groq (<1s) -> remaining Gemini fallbacks with cooldown tracking."""
    gemini = get_gemini_client()
    groq_client = get_groq_client()
    last_exc: Exception | None = None

    fast_gemini = [m for m in gemini_chain if "flash-lite" in m or "hydrogen" in m]
    tail_gemini = [m for m in gemini_chain if m not in fast_gemini]

    def try_gemini_list(models: list[str]) -> str | None:
        nonlocal last_exc
        if gemini is None:
            return None
        for model_name in models:
            if not _is_model_ready(model_name):
                continue
            try:
                txt = _call_gemini(
                    gemini,
                    model_name,
                    system_prompt,
                    user_prompt,
                    temperature=temperature,
                    json_mode=json_mode,
                    timeout_ms=timeout_ms,
                )
                if txt:
                    return txt
            except Exception as exc:
                _mark_model_cooldown(model_name, exc)
                logger.warning("Gemini model %s failed, trying next fallback: %s", model_name, exc)
                last_exc = exc
        return None

    # 1. Fast primary Gemini chain (Hydrogen -> 3.5 Flash Lite)
    out = try_gemini_list(fast_gemini)
    if out is not None:
        return out

    # 2. Sub-second Groq fallback before slower mid-tier models
    if groq_client is not None:
        try:
            txt = _call_groq(
                groq_client,
                system_prompt,
                user_prompt,
                temperature=temperature,
                json_mode=json_mode,
            )
            if txt:
                return txt
        except Exception as exc:
            last_exc = exc

    # 3. Remaining Gemini models (e.g. 3.5 Flash), including cooled-down ones if everything else failed
    out = try_gemini_list(tail_gemini)
    if out is not None:
        return out

    if gemini is not None:
        # Final pass ignoring cooldowns in case all primary models were temporarily marked
        for model_name in gemini_chain:
            try:
                txt = _call_gemini(
                    gemini,
                    model_name,
                    system_prompt,
                    user_prompt,
                    temperature=temperature,
                    json_mode=json_mode,
                    timeout_ms=timeout_ms,
                )
                if txt:
                    return txt
            except Exception as exc:
                last_exc = exc

    if gemini is None and groq_client is None:
        raise ServiceNotConfiguredError(
            "No LLM key configured. Add GEMINI_API_KEY (or GROQ_API_KEY) to backend/.env."
        )
    if last_exc is not None:
        raise last_exc
    return ""


def generate_structured_json(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    """Generate structured JSON using Gemini Hydrogen -> 3.5 Flash Lite -> Groq -> 3.5 Flash."""
    settings = get_settings()
    raw_text = _generate_with_chain(
        system_prompt,
        user_prompt,
        gemini_chain=settings.gemini_model_chain,
        temperature=0.75,
        json_mode=True,
        timeout_ms=12000,
    )
    return _parse_json_safe(raw_text)


def generate_short_text(system_prompt: str, user_prompt: str) -> str:
    """Generate concise plain text preferring Flash Lite -> Hydrogen -> Groq."""
    chain = get_settings().gemini_model_chain
    lite_first = [m for m in chain if "lite" in m] + [m for m in chain if "lite" not in m]
    return _generate_with_chain(
        system_prompt,
        user_prompt,
        gemini_chain=lite_first,
        temperature=0.65,
        json_mode=False,
        timeout_ms=10500,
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
