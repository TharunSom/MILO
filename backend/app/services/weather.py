import logging
import re
import time
from typing import Any
import httpx

logger = logging.getLogger(__name__)

_HTTP_CLIENT: httpx.Client | None = None
_GEO_CACHE: dict[str, tuple[float, float, str]] = {
    "bengaluru": (12.9716, 77.5946, "Bengaluru, India"),
    "bangalore": (12.9716, 77.5946, "Bengaluru, India"),
    "mysuru": (12.2958, 76.6394, "Mysuru, India"),
    "mysore": (12.2958, 76.6394, "Mysuru, India"),
    "mumbai": (19.0760, 72.8777, "Mumbai, India"),
    "delhi": (28.6139, 77.2090, "New Delhi, India"),
    "chennai": (13.0827, 80.2707, "Chennai, India"),
    "hyderabad": (17.3850, 78.4867, "Hyderabad, India"),
}
_WEATHER_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 600.0

_WEATHER_KEYWORDS_RE = re.compile(
    r"\b(?:weather|temperature|forecast|rain|raining|rainy|humid|humidity|sunny|cloudy|wind|climate|umbrella|cold\s+outside|hot\s+outside|warm\s+today)\b"
    r"|(?:ಹವಾಮಾನ|ಮಳೆ|ಬಿಸಿಲು|ಚಳಿ|ತಾಪಮಾನ|ವಾತಾವರಣ)",
    re.IGNORECASE,
)
_CITY_CAPTURE_RE = re.compile(
    r"\b(?:in|at|for|of)\s+([A-Za-z][A-Za-z\s]{1,30}?)(?:[?.!,]|$|\s+(?:right\s+now|today|tomorrow|now|tonight|this|right|please)\b)",
    re.IGNORECASE,
)
_TRAILING_CITY_WORDS = {
    "today",
    "tomorrow",
    "now",
    "right",
    "tonight",
    "please",
    "weather",
    "outside",
}
_STOPWORDS = _TRAILING_CITY_WORDS | {"there", "here", "the", "a", "my"}

_WMO_CONDITIONS = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Foggy",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Light snow",
    80: "Light rain showers",
    81: "Rain showers",
    82: "Heavy rain showers",
    95: "Thunderstorm",
}


def _get_client() -> httpx.Client:
    global _HTTP_CLIENT
    if _HTTP_CLIENT is None or _HTTP_CLIENT.is_closed:
        _HTTP_CLIENT = httpx.Client(timeout=3.0)
    return _HTTP_CLIENT


def is_weather_query(text: str) -> bool:
    return bool(_WEATHER_KEYWORDS_RE.search(text or ""))


def extract_weather_city(text: str, default_city: str | None = None) -> str:
    m = _CITY_CAPTURE_RE.search(text or "")
    if m:
        tokens = [t for t in m.group(1).strip().split() if t.lower() not in _TRAILING_CITY_WORDS]
        candidate = " ".join(tokens).strip()
        if candidate and candidate.lower() not in _STOPWORDS:
            return candidate
    if default_city and default_city.strip():
        return default_city.strip()
    return "Bengaluru"


def get_live_weather_sync(city: str, fallback_city: str | None = None) -> dict[str, Any] | None:
    """Fetch current real-world weather via Open-Meteo (free, no key needed, 10m cache)."""
    clean_city = (city or fallback_city or "Bengaluru").strip()
    key = clean_city.lower()

    cached = _WEATHER_CACHE.get(key)
    now = time.monotonic()
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    client = _get_client()
    try:
        geo = _GEO_CACHE.get(key)
        if geo is None:
            gr = client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": clean_city, "count": 1, "format": "json"},
            )
            gr.raise_for_status()
            results = gr.json().get("results") or []
            if not results:
                fb = (fallback_city or "Bengaluru").strip()
                if fb.lower() != key:
                    return get_live_weather_sync(fb)
                return None
            top = results[0]
            label_parts = [p for p in (top.get("name"), top.get("country")) if p]
            geo = (float(top["latitude"]), float(top["longitude"]), ", ".join(label_parts))
            _GEO_CACHE[key] = geo

        lat, lon, resolved_name = geo
        wr = client.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
                "forecast_days": 1,
                "timezone": "auto",
            },
        )
        wr.raise_for_status()
        payload = wr.json()
        cur = payload.get("current") or {}
        daily = payload.get("daily") or {}
        code = int(cur.get("weather_code", 0) or 0)
        summary = {
            "city": resolved_name,
            "temperature_c": cur.get("temperature_2m"),
            "feels_like_c": cur.get("apparent_temperature"),
            "condition": _WMO_CONDITIONS.get(code, "Clear to partly cloudy"),
            "humidity_pct": cur.get("relative_humidity_2m"),
            "wind_kmh": cur.get("wind_speed_10m"),
            "high_c": (daily.get("temperature_2m_max") or [None])[0],
            "low_c": (daily.get("temperature_2m_min") or [None])[0],
            "rain_chance_pct": (daily.get("precipitation_probability_max") or [None])[0],
        }
        _WEATHER_CACHE[key] = (now, summary)
        return summary
    except Exception as exc:
        logger.warning("Live weather lookup failed for %s: %s", clean_city, exc)
        return None
