from datetime import datetime, timedelta, timezone
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    ConversationTurn,
    DailyCheckin,
    PuzzleSession,
    SafetyAlert,
    WellbeingSnapshot,
)
from app.services.safety import TELE_MANAS_RESOURCE

MOOD_SCORE_MAP = {
    "Great": 5,
    "Good": 4,
    "Okay": 3,
    "Not well": 2,
    "Need support": 1,
}

SLEEP_QUALITY_BONUS = {
    "Restful": 15.0,
    "Fair": 5.0,
    "Restless": -10.0,
}


def compute_sleep_component(sleep_hours: float, sleep_quality: str) -> float:
    if 6.5 <= sleep_hours <= 8.5:
        base = 82.0
    elif 5.5 <= sleep_hours < 6.5 or 8.5 < sleep_hours <= 9.5:
        base = 65.0
    elif 4.5 <= sleep_hours < 5.5:
        base = 45.0
    else:
        base = 30.0
    score = base + SLEEP_QUALITY_BONUS.get(sleep_quality, 0.0)
    return max(0.0, min(100.0, round(score, 1)))


def compute_engagement_component(db: Session, senior_id: str) -> tuple[float, int, int, int]:
    since = datetime.now(timezone.utc) - timedelta(days=3)
    recent_checkins = (
        db.execute(
            select(func.count(DailyCheckin.id))
            .where(DailyCheckin.senior_id == senior_id)
            .where(DailyCheckin.created_at >= since)
        ).scalar()
        or 0
    )
    recent_chats = (
        db.execute(
            select(func.count(ConversationTurn.id))
            .where(ConversationTurn.senior_id == senior_id)
            .where(ConversationTurn.role == "user")
            .where(ConversationTurn.created_at >= since)
        ).scalar()
        or 0
    )
    recent_puzzles = (
        db.execute(
            select(func.count(PuzzleSession.id))
            .where(PuzzleSession.senior_id == senior_id)
            .where(PuzzleSession.completed.is_(True))
            .where(PuzzleSession.created_at >= since)
        ).scalar()
        or 0
    )

    score = min(100.0, 25.0 + recent_checkins * 20.0 + min(recent_chats, 6) * 5.0 + recent_puzzles * 10.0)
    return round(score, 1), int(recent_checkins), int(recent_chats), int(recent_puzzles)


def record_checkin_and_evaluate_wellbeing(
    db: Session,
    senior_id: str,
    mood: str,
    sleep_hours: float,
    sleep_quality: str,
    notes: str | None = None,
) -> tuple[DailyCheckin, WellbeingSnapshot, bool]:
    """Store a real check-in and compute an explainable Low/Medium/High wellbeing snapshot."""
    mood_score = MOOD_SCORE_MAP[mood]
    checkin = DailyCheckin(
        senior_id=senior_id,
        mood=mood,
        mood_score=mood_score,
        sleep_hours=sleep_hours,
        sleep_quality=sleep_quality,
        notes=notes,
    )
    db.add(checkin)
    db.commit()
    db.refresh(checkin)

    previous_snapshot = (
        db.execute(
            select(WellbeingSnapshot)
            .where(WellbeingSnapshot.senior_id == senior_id)
            .order_by(WellbeingSnapshot.created_at.desc())
            .limit(1)
        )
        .scalars()
        .first()
    )

    mood_comp = round((mood_score / 5.0) * 100.0, 1)
    sleep_comp = compute_sleep_component(sleep_hours, sleep_quality)
    eng_comp, cnt_checkins, cnt_chats, cnt_puzzles = compute_engagement_component(db, senior_id)

    composite = round(0.45 * mood_comp + 0.35 * sleep_comp + 0.20 * eng_comp, 1)

    if composite >= 74.0 and mood_score >= 3:
        level = "High"
    elif composite >= 48.0 and mood_score >= 2:
        level = "Medium"
    else:
        level = "Low"

    trend_note = ""
    if previous_snapshot is not None:
        delta = round(composite - previous_snapshot.composite_score, 1)
        if delta >= 6:
            trend_note = f" Up +{delta} pts from the previous reading."
        elif delta <= -6:
            trend_note = f" Down {delta} pts from the previous reading."
        else:
            trend_note = " Steady compared with the previous reading."

    explanation = (
        f"Indicator is {level} ({composite}/100). Mood reported as '{mood}', "
        f"sleep was {sleep_hours}h ({sleep_quality}), with {cnt_checkins} check-in(s), "
        f"{cnt_chats} conversation turn(s), and {cnt_puzzles} puzzle(s) over the past 3 days."
        f"{trend_note}"
    )

    if level == "High":
        suggested_action = (
            "Keep encouraging light walks, puzzle play, and sharing stories in Memory Lane."
        )
    elif level == "Medium":
        suggested_action = (
            "Check in with a friendly phone call today and encourage a calm evening rest routine."
        )
    else:
        suggested_action = (
            "Prioritize a warm personal call today, review sleep/mood notes, and offer supportive care."
        )

    snapshot = WellbeingSnapshot(
        senior_id=senior_id,
        level=level,
        composite_score=composite,
        mood_component=mood_comp,
        sleep_component=sleep_comp,
        engagement_component=eng_comp,
        explanation=explanation,
        suggested_action=suggested_action,
    )
    db.add(snapshot)
    db.commit()
    db.refresh(snapshot)

    alert_created = False
    if mood == "Need support" or level == "Low":
        severity = "critical" if mood == "Need support" else "warning"
        alert = SafetyAlert(
            senior_id=senior_id,
            severity=severity,
            trigger_type="wellbeing_drop",
            title=f"Wellbeing Indicator is {level} ({mood})",
            explanation=explanation,
            suggested_action=suggested_action,
            support_resource=TELE_MANAS_RESOURCE,
        )
        db.add(alert)
        db.commit()
        alert_created = True

    return checkin, snapshot, alert_created
