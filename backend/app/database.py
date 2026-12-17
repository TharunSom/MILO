from collections.abc import Generator
import logging
from fastapi import HTTPException, status
from pgvector.sqlalchemy import Vector
from sqlalchemy import JSON, Engine, create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.types import TypeDecorator

from app.config import get_settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """SQLAlchemy ORM declarative base."""


class EmbeddingVector(TypeDecorator):
    """pgvector Vector(dim) on PostgreSQL, JSON list fallback for isolated SQLite tests."""

    impl = JSON
    cache_ok = True

    def __init__(self, dim: int = 768) -> None:
        super().__init__()
        self.dim = dim

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(Vector(self.dim))
        return dialect.type_descriptor(JSON())


_engine: Engine | None = None
_SessionLocal: sessionmaker[Session] | None = None


def configure_engine(database_url: str | None = None) -> Engine | None:
    """Create or reconfigure SQLAlchemy engine and session factory."""
    global _engine, _SessionLocal
    url = database_url if database_url is not None else get_settings().normalized_database_url
    if not url:
        _engine = None
        _SessionLocal = None
        return None

    connect_args = {}
    if url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}

    _engine = create_engine(
        url,
        pool_pre_ping=True,
        connect_args=connect_args,
    )
    _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    return _engine


def init_db() -> bool:
    """Initialize pgvector extension (on PostgreSQL) and create all tables."""
    engine = _engine or configure_engine()
    if engine is None:
        logger.warning("DATABASE_URL is not configured. Skipping database initialization.")
        return False

    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))

    import app.models  # noqa: F401  Ensure all ORM models are registered on Base

    Base.metadata.create_all(bind=engine)
    logger.info("Database schema initialized successfully (%s).", engine.dialect.name)
    return True


def get_session_factory() -> sessionmaker[Session] | None:
    if _SessionLocal is None:
        configure_engine()
    return _SessionLocal


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding an active SQLAlchemy Session."""
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured. Set DATABASE_URL in backend/.env and restart.",
        )
    db = factory()
    try:
        yield db
    finally:
        db.close()
