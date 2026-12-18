import json
import logging
import re
import time
from typing import Any
from google import genai
from google.genai import types
from groq import Groq

from app.config import get_settings

logger = logging.getLogger(__name__)

_GEMINI_CLIENT_CACHE: tuple[str, genai.Client] | None = None
_GROQ_CLIENT_CACHE: tuple[str, Groq] | None = None


class ServiceNotConfiguredError(RuntimeError):
    """Raised when a required external AI/voice API key is missing."""


def get_gemini_client() -> genai.Client | None:
    global _GEMINI_CLIENT_CACHE
    key = get_settings().gemini_api_key.strip()
    if not key:
        return None
    if _GEMINI_CLIENT_CACHE is None or _GEMINI_CLIENT_CACHE[0] != key:
        _GEMINI_CLIENT_CACHE = (key, genai.Client(api_key=key))
    return _GEMINI_CLIENT_CACHE[1]


def get_groq_client() -> Groq | None:
    global _GROQ_CLIENT_CACHE
    key = get_settings().groq_api_key.strip()
    if not key:
        return None
    if _GROQ_CLIENT_CACHE is None or _GROQ_CLIENT_CACHE[0] != key:
        _GROQ_CLIENT_CACHE = (key, Groq(api_key=key))
    return _GROQ_CLIENT_CACHE[1]


_GROQ_CHAT_MODELS = ("qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b")
_MODEL_COOLDOWN_UNTIL: dict[str, float] = {}


def _is_model_ready(model_name: str) -> bool:
    until = _MODEL_COOLDOWN_UNTIL.get(model_name, 0.0)
    return time.monotonic() >= until


def _mark_model_cooldown(model_name: str, exc: Exception) -> None:
    msg = str(exc)
    if "404" in msg or "NOT_FOUND" in msg or "does not exist" in msg:
        _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + 3600.0
    elif "429" in msg or "RESOURCE_EXHAUSTED" in msg or "rate_limit" in msg.lower():
        _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + 600.0
    elif any(
        code in msg.upper()
        for code in ("503", "504", "UNAVAILABLE", "DEADLINE_EXCEEDED", "TIMED OUT", "TIMEOUT")
    ):
        _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + 120.0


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
    """Invoke sub-second Groq chat models with cooldown tracking and Kannada model affinity."""
    model_order = (
        ("openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b")
        if "ಕನ್ನಡ" in system_prompt
        else _GROQ_CHAT_MODELS
    )
    last_exc: Exception | None = None
    for model_name in model_order:
        if not _is_model_ready(model_name):
            continue
        try:
            kwargs: dict[str, Any] = {
                "model": model_name,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": temperature,
                "timeout": 8.0,
            }
            if json_mode:
                kwargs["response_format"] = {"type": "json_object"}
            completion = groq_client.chat.completions.create(**kwargs)
            txt = (completion.choices[0].message.content or "").strip()
            if txt:
                return txt
        except Exception as exc:
            _mark_model_cooldown(model_name, exc)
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
    prefer_groq: bool = True,
) -> str:
    """Route interactive turns through sub-second Groq first, then fast Gemini fallbacks."""
    gemini = get_gemini_client()
    groq_client = get_groq_client()
    last_exc: Exception | None = None

    fast_gemini = [m for m in gemini_chain if "flash-lite" in m or "hydrogen" in m]
    tail_gemini = [m for m in gemini_chain if m not in fast_gemini]

    def try_groq() -> str | None:
        nonlocal last_exc
        if groq_client is None:
            return None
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
        return None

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

    if prefer_groq:
        out = try_groq()
        if out is not None:
            return out

    # Primary fast Gemini chain (Hydrogen / Flash Lite when ready)
    out = try_gemini_list(fast_gemini)
    if out is not None:
        return out

    if not prefer_groq:
        out = try_groq()
        if out is not None:
            return out

    # Remaining Gemini models (e.g. 3.5 Flash)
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
    """Generate structured JSON using sub-second Groq primary -> Gemini fallback."""
    settings = get_settings()
    raw_text = _generate_with_chain(
        system_prompt,
        user_prompt,
        gemini_chain=settings.gemini_model_chain,
        temperature=0.75,
        json_mode=True,
        timeout_ms=11000,
        prefer_groq=True,
    )
    return _parse_json_safe(raw_text)


def generate_short_text(system_prompt: str, user_prompt: str) -> str:
    """Generate concise plain text using sub-second Groq primary -> Gemini Flash Lite."""
    chain = get_settings().gemini_model_chain
    lite_first = [m for m in chain if "lite" in m] + [m for m in chain if "lite" not in m]
    return _generate_with_chain(
        system_prompt,
        user_prompt,
        gemini_chain=lite_first,
        temperature=0.65,
        json_mode=False,
        timeout_ms=10500,
        prefer_groq=True,
    )


def _parse_json_safe(raw: str) -> dict[str, Any]:
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", raw, flags=re.IGNORECASE).strip()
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
    match = re.search(r"\{[\s\S]*\}", cleaned)
    if match:
        try:
            parsed = json.loads(match.group(0))
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass
    return {"reply": cleaned or raw}
