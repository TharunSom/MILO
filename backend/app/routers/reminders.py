from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Reminder, SeniorProfile
from app.schemas import ReminderCreate, ReminderOut

router = APIRouter(prefix="/api/reminders", tags=["reminders"])


@router.get("/{senior_id}", response_model=list[ReminderOut])
def list_reminders(senior_id: str, db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(Reminder)
            .where(Reminder.senior_id == senior_id)
            .order_by(Reminder.scheduled_time.asc())
        )
        .scalars()
        .all()
    )


@router.post("", response_model=ReminderOut, status_code=status.HTTP_201_CREATED)
def create_reminder(payload: ReminderCreate, db: Session = Depends(get_db)):
    if db.get(SeniorProfile, payload.senior_id) is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    reminder = Reminder(**payload.model_dump())
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.patch("/{reminder_id}/complete", response_model=ReminderOut)
def complete_reminder(reminder_id: str, db: Session = Depends(get_db)):
    reminder = db.get(Reminder, reminder_id)
    if reminder is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    reminder.last_completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.delete("/{reminder_id}")
def delete_reminder(reminder_id: str, db: Session = Depends(get_db)):
    reminder = db.get(Reminder, reminder_id)
    if reminder is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    db.delete(reminder)
    db.commit()
    return {"deleted": True}
