from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import (
    ConsentSettings,
    DailyCheckin,
    MemoryLaneStory,
    PuzzleSession,
    Reminder,
    SafetyAlert,
    SeniorProfile,
    WellbeingSnapshot,
)
from app.schemas import CaregiverDashboardOut

router = APIRouter(prefix="/api/caregiver", tags=["caregiver"])


@router.get("/dashboard/{senior_id}", response_model=CaregiverDashboardOut)
def get_caregiver_dashboard(senior_id: str, db: Session = Depends(get_db)):
    stmt = (
        select(SeniorProfile)
        .where(SeniorProfile.id == senior_id)
        .options(selectinload(SeniorProfile.consent), selectinload(SeniorProfile.caregivers))
    )
    senior = db.execute(stmt).scalar_one_or_none()
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    consent = senior.consent
    if consent is None:
        consent = ConsentSettings(senior_id=senior.id)
        db.add(consent)
        db.commit()
        db.refresh(consent)

    wellbeing_history = []
    latest_wellbeing = None
    if consent.share_wellbeing_trends:
        wellbeing_history = list(
            db.execute(
                select(WellbeingSnapshot)
                .where(WellbeingSnapshot.senior_id == senior_id)
                .order_by(WellbeingSnapshot.created_at.desc())
                .limit(14)
            )
            .scalars()
            .all()
        )
        wellbeing_history.reverse()
        latest_wellbeing = wellbeing_history[-1] if wellbeing_history else None

    checkins = []
    if consent.share_checkin_history:
        checkins = list(
            db.execute(
                select(DailyCheckin)
                .where(DailyCheckin.senior_id == senior_id)
                .order_by(DailyCheckin.created_at.desc())
                .limit(14)
            )
            .scalars()
            .all()
        )

    alerts = []
    if consent.share_safety_alerts:
        alerts = list(
            db.execute(
                select(SafetyAlert)
                .where(SafetyAlert.senior_id == senior_id)
                .order_by(SafetyAlert.created_at.desc())
                .limit(20)
            )
            .scalars()
            .all()
        )

    shared_memories = []
    if consent.share_approved_memories:
        shared_memories = list(
            db.execute(
                select(MemoryLaneStory)
                .where(MemoryLaneStory.senior_id == senior_id)
                .where(MemoryLaneStory.approved_by_senior.is_(True))
                .where(MemoryLaneStory.shared_with_family.is_(True))
                .order_by(MemoryLaneStory.created_at.desc())
            )
            .scalars()
            .all()
        )

    puzzle_sessions = list(
        db.execute(select(PuzzleSession).where(PuzzleSession.senior_id == senior_id))
        .scalars()
        .all()
    )
    completed_puzzles = [p for p in puzzle_sessions if p.completed]
    puzzle_stats = {
        "total_sessions": len(puzzle_sessions),
        "completed_count": len(completed_puzzles),
        "best_score": max((p.score for p in puzzle_sessions), default=0),
    }

    active_reminders = list(
        db.execute(
            select(Reminder)
            .where(Reminder.senior_id == senior_id)
            .where(Reminder.is_active.is_(True))
            .order_by(Reminder.scheduled_time.asc())
        )
        .scalars()
        .all()
    )

    return CaregiverDashboardOut(
        senior=senior,
        consent=consent,
        latest_wellbeing=latest_wellbeing,
        wellbeing_history=wellbeing_history,
        checkins=checkins,
        alerts=alerts,
        shared_memories=shared_memories,
        puzzle_stats=puzzle_stats,
        active_reminders=active_reminders,
    )
