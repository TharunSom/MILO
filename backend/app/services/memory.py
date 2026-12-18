import logging
import math
from pgvector.sqlalchemy import Vector
from sqlalchemy import cast, select
from sqlalchemy.orm import Session

from app.models import SemanticMemory
from app.services.llm import embed_text

logger = logging.getLogger(__name__)


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def save_semantic_memory(
    db: Session,
    senior_id: str,
    summary: str,
    category: str = "personal",
    importance: int = 3,
) -> SemanticMemory:
    """Persist a personal memory with a pgvector embedding (avoiding exact duplicates)."""
    cleaned = summary.strip()
    existing = (
        db.execute(
            select(SemanticMemory)
            .where(SemanticMemory.senior_id == senior_id)
            .where(SemanticMemory.summary == cleaned)
        )
        .scalars()
        .first()
    )
    if existing:
        return existing

    vec = embed_text(cleaned)
    mem = SemanticMemory(
        senior_id=senior_id,
        category=category,
        summary=cleaned,
        importance=importance,
        embedding=vec,
    )
    db.add(mem)
    db.commit()
    db.refresh(mem)
    return mem


def retrieve_relevant_memories(
    db: Session,
    senior_id: str,
    query: str,
    limit: int = 5,
) -> list[SemanticMemory]:
    """Retrieve top relevant semantic memories via pgvector cosine distance (or fast SQL when <= limit)."""
    recent_memories = list(
        db.execute(
            select(SemanticMemory)
            .where(SemanticMemory.senior_id == senior_id)
            .order_by(SemanticMemory.importance.desc(), SemanticMemory.created_at.desc())
            .limit(limit + 1)
        )
        .scalars()
        .all()
    )
    if not recent_memories:
        return []
    if len(recent_memories) <= limit:
        return recent_memories

    query_vec = embed_text(query)
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"

    if dialect == "postgresql" and query_vec is not None:
        try:
            stmt = (
                select(SemanticMemory)
                .where(SemanticMemory.senior_id == senior_id)
                .where(SemanticMemory.embedding.is_not(None))
                .order_by(cast(SemanticMemory.embedding, Vector(768)).cosine_distance(query_vec))
                .limit(limit)
            )
            results = list(db.execute(stmt).scalars().all())
            if results:
                return results
        except Exception as exc:
            logger.warning("pgvector query fallback triggered: %s", exc)
            db.rollback()

    all_memories = list(
        db.execute(
            select(SemanticMemory)
            .where(SemanticMemory.senior_id == senior_id)
            .order_by(SemanticMemory.importance.desc(), SemanticMemory.created_at.desc())
        )
        .scalars()
        .all()
    )
    if query_vec is not None:
        scored = []
        for mem in all_memories:
            score = (
                _cosine_similarity(query_vec, mem.embedding)
                if isinstance(mem.embedding, list)
                else 0.0
            )
            scored.append((score, mem))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [item[1] for item in scored[:limit]]

    return all_memories[:limit]
