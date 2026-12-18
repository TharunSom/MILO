from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from backend/.env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-4-hydrogen"
    gemini_fallback_models: str = "gemini-3.5-flash-lite,gemini-3.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    groq_api_key: str = ""
    groq_stt_model: str = "whisper-large-v3-turbo"
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = "qXpMhyvQqiRxWQs4qSSB"
    elevenlabs_kannada_voice_id: str = "GZ06CDMlnfEWHVD8qkrc"
    elevenlabs_model_id: str = "eleven_flash_v2_5"
    elevenlabs_kannada_model_id: str = "eleven_v3"
    app_env: str = "development"
    cors_origins: str = "*"

    @property
    def normalized_database_url(self) -> str:
        """Normalize postgres:// or postgresql:// URLs to SQLAlchemy psycopg v3 format."""
        raw = self.database_url.strip()
        if not raw:
            return ""
        if raw.startswith("postgres://"):
            return "postgresql+psycopg://" + raw[len("postgres://") :]
        if raw.startswith("postgresql://"):
            return "postgresql+psycopg://" + raw[len("postgresql://") :]
        return raw

    @property
    def gemini_model_chain(self) -> list[str]:
        """Ordered primary + fallback Gemini models (e.g. gemini-4-hydrogen -> 3.5-flash -> 3.5-flash-lite)."""
        models = [self.gemini_model.strip()]
        for item in self.gemini_fallback_models.split(","):
            m = item.strip()
            if m and m not in models:
                models.append(m)
        return [m for m in models if m]

    @property
    def cors_origin_list(self) -> list[str]:
        raw = self.cors_origins.strip()
        if raw == "*" or not raw:
            return ["*"]
        return [item.strip() for item in raw.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
