import html
import logging
import re
import time
import xml.etree.ElementTree as ET
import httpx

logger = logging.getLogger(__name__)

_CLIENT: httpx.Client | None = None
_SEARCH_CACHE: dict[str, tuple[float, str]] = {}
_CACHE_TTL_SECONDS = 300.0

_WORLD_QUERY_RE = re.compile(
    r"\b(?:who|what|when|where|which|why|how\s+(?:many|much|old|far|tall|long|to)|"
    r"news|headline|latest|score|cricket|ipl|match|won|winner|price|rate|gold|petrol|"
    r"prime\s+minister|president|chief\s+minister|capital|population|history|founded|"
    r"festival|holiday|diwali|ugadi|independence|recipe|meaning|define|explain|tell\s+me\s+about)\b"
    r"|(?:ಯಾರು|ಏನು|ಯಾವಾಗ|ಎಲ್ಲಿ|ಎಷ್ಟು|ಸುದ್ದಿ|ಕ್ರಿಕೆಟ್|ಬೆಲೆ|ಪ್ರಧಾನಿ|ಮುಖ್ಯಮಂತ್ರಿ|ರಾಜಧಾನಿ|ಹಬ್ಬ|ಮಾಹಿತಿ)",
    re.IGNORECASE,
)
_PERSONAL_SKIP_RE = re.compile(
    r"\b(?:your\s+name|who\s+are\s+you|how\s+are\s+you|tell\s+me\s+a\s+joke|my\s+check|my\s+mood|my\s+memory|medicine|remember)\b",
    re.IGNORECASE,
)
_REALTIME_RE = re.compile(
    r"\b(?:today|latest|current|now|2025|2026|2027|news|headline|score|price|rate|won|match|live)\b"
    r"|(?:ಇಂದು|ಈಗ|ಸುದ್ದಿ|ಬೆಲೆ|ಸ್ಕೋರ್)",
    re.IGNORECASE,
)


def _get_client() -> httpx.Client:
    global _CLIENT
    if _CLIENT is None or _CLIENT.is_closed:
        _CLIENT = httpx.Client(
            timeout=3.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; MILOCompanion/1.0)"},
        )
    return _CLIENT


def needs_world_lookup(text: str) -> bool:
    cleaned = (text or "").strip()
    if len(cleaned) < 4:
        return False
    if _PERSONAL_SKIP_RE.search(cleaned):
        return False
    return bool(_WORLD_QUERY_RE.search(cleaned))


def fetch_world_knowledge_sync(query: str) -> str | None:
    """Fetch concise real-world facts/news via DuckDuckGo & Google News RSS (5m cache)."""
    cleaned = (query or "").strip()
    if not cleaned:
        return None

    key = cleaned.lower()
    now = time.monotonic()
    cached = _SEARCH_CACHE.get(key)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    client = _get_client()
    snippets: list[str] = []
    is_realtime = bool(_REALTIME_RE.search(cleaned))

    try:
        if not is_realtime:
            ia = client.get(
                "https://api.duckduckgo.com/",
                params={"q": cleaned, "format": "json", "no_html": 1, "skip_disambig": 1},
            )
            if ia.status_code == 200:
                data = ia.json()
                ans = (data.get("AbstractText") or data.get("Answer") or "").strip()
                if ans:
                    snippets.append(ans[:320])

        if not snippets or is_realtime:
            ddg = client.post("https://html.duckduckgo.com/html/", data={"q": cleaned})
            if ddg.status_code == 200:
                found = re.findall(r'class="result__snippet"[^>]*>(.*?)</a>', ddg.text, flags=re.S)
                for raw in found[:3]:
                    plain = re.sub(r"<[^>]+>", "", html.unescape(raw)).strip()
                    if plain:
                        snippets.append(plain[:220])

        if is_realtime and len(snippets) < 2:
            rss = client.get(
                "https://news.google.com/rss/search",
                params={"q": cleaned, "hl": "en-IN", "gl": "IN", "ceid": "IN:en"},
            )
            if rss.status_code == 200 and rss.text.strip().startswith("<"):
                root = ET.fromstring(rss.text)
                for it in root.findall(".//item")[:3]:
                    title = (it.findtext("title") or "").strip()
                    if title:
                        snippets.append(title)
    except Exception as exc:
        logger.warning("World search lookup skipped for %r: %s", cleaned[:60], exc)

    if not snippets:
        return None

    combined = " | ".join(dict.fromkeys(snippets))[:650]
    _SEARCH_CACHE[key] = (now, combined)
    return combined
