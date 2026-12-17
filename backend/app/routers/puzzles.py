from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import PuzzleSession, SeniorProfile
from app.schemas import PuzzleSessionCreate, PuzzleSessionOut

router = APIRouter(prefix="/api/puzzles", tags=["puzzles"])


@router.post("/sessions", response_model=PuzzleSessionOut, status_code=status.HTTP_201_CREATED)
def record_puzzle_session(payload: PuzzleSessionCreate, db: Session = Depends(get_db)):
    if db.get(SeniorProfile, payload.senior_id) is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    session = PuzzleSession(**payload.model_dump())
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/sessions/{senior_id}", response_model=list[PuzzleSessionOut])
def list_puzzle_sessions(senior_id: str, limit: int = 30, db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(PuzzleSession)
            .where(PuzzleSession.senior_id == senior_id)
            .order_by(PuzzleSession.created_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )


@router.get("/stats/{senior_id}")
def get_puzzle_stats(senior_id: str, db: Session = Depends(get_db)):
    sessions = list(
        db.execute(
            select(PuzzleSession).where(PuzzleSession.senior_id == senior_id)
        )
        .scalars()
        .all()
    )
    completed = [s for s in sessions if s.completed]
    by_game: dict[str, int] = {}
    for s in completed:
        by_game[s.game_type] = by_game.get(s.game_type, 0) + 1
    best_score = max((s.score for s in sessions), default=0)
    return {
        "total_sessions": len(sessions),
        "completed_count": len(completed),
        "best_score": best_score,
        "by_game": by_game,
    }
