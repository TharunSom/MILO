from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DailyCheckin, SafetyAlert, SeniorProfile, WellbeingSnapshot
from app.schemas import (
    CheckinCreate,
    CheckinOut,
    CheckinResultOut,
    SOSRequest,
    SafetyAlertOut,
    WellbeingSnapshotOut,
)
from app.services.safety import TELE_MANAS_RESOURCE
from app.services.wellbeing import record_checkin_and_evaluate_wellbeing

router = APIRouter(prefix="/api/wellbeing", tags=["wellbeing"])


@router.post("/checkin", response_model=CheckinResultOut, status_code=status.HTTP_201_CREATED)
def submit_daily_checkin(payload: CheckinCreate, db: Session = Depends(get_db)):
    senior = db.get(SeniorProfile, payload.senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    checkin, snapshot, alert_created = record_checkin_and_evaluate_wellbeing(
        db=db,
        senior_id=payload.senior_id,
        mood=payload.mood,
        sleep_hours=payload.sleep_hours,
        sleep_quality=payload.sleep_quality,
        notes=payload.notes,
    )

    is_kn = (senior.preferred_language or "en") == "kn"
    mood_kn = {
        "Great": "ತುಂಬಾ ಚೆನ್ನಾಗಿ",
        "Good": "ಚೆನ್ನಾಗಿ",
        "Okay": "ಪರವಾಗಿಲ್ಲ",
        "Not well": "ಸರಿ ಇಲ್ಲ",
        "Need support": "ಬೆಂಬಲ ಬೇಕು",
    }.get(payload.mood, payload.mood)

    if payload.mood in ("Great", "Good"):
        if is_kn:
            milo_msg = (
                f"ಧನ್ಯವಾದಗಳು {senior.preferred_name}! ನೀವು {payload.sleep_hours} ಗಂಟೆ ನಿದ್ದೆ ಮಾಡಿ "
                f"{mood_kn} ಇದ್ದೀರಿ ಎಂದು ಕೇಳಿ ತುಂಬಾ ಖುಷಿಯಾಯಿತು."
            )
        else:
            milo_msg = (
                f"Thank you for checking in, {senior.preferred_name}! "
                f"Glad to hear you're feeling {payload.mood.lower()} after {payload.sleep_hours}h of sleep."
            )
        expr = "laugh"
    elif payload.mood == "Okay":
        if is_kn:
            milo_msg = (
                f"ನಿಮ್ಮ ಚೆಕ್-ಇನ್ ದಾಖಲಾಗಿದೆ {senior.preferred_name}. "
                f"ಮನಸ್ಸಿಗೆ ಖುಷಿ ತರಲು ಒಂದು ಸಣ್ಣ ಒಗಟು ಅಥವಾ ತಮಾಷೆ ಹೇಳಲೇ?"
            )
        else:
            milo_msg = (
                f"Logged your check-in, {senior.preferred_name}. An okay day is welcome here—want to play a gentle puzzle or hear a joke?"
            )
        expr = "calm"
    else:
        if is_kn:
            milo_msg = (
                f"ನೀವು ನನಗೆ ತಿಳಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು {senior.preferred_name}. "
                f"ಇಂದು ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ—ನಾನು ನಿಮ್ಮ ಜೊತೆಗಿದ್ದೇನೆ. ಹೆಚ್ಚುವರಿ ಸಹಾಯಕ್ಕೆ ಟೆಲಿ-ಮನಸ್ 14416 ಯಾವಾಗಲೂ ಲಭ್ಯವಿದೆ."
            )
        else:
            milo_msg = (
                f"I'm glad you told me, {senior.preferred_name}. Take things gently today—I'm right here, and Tele-MANAS 14416 is always available if you want extra support."
            )
        expr = "care"

    return CheckinResultOut(
        checkin=checkin,
        wellbeing=snapshot,
        milo_response=milo_msg,
        orb_expression=expr,  # type: ignore[arg-type]
        safety_alert_created=alert_created,
    )


@router.get("/checkins/{senior_id}", response_model=list[CheckinOut])
def get_checkin_history(senior_id: str, limit: int = 30, db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(DailyCheckin)
            .where(DailyCheckin.senior_id == senior_id)
            .order_by(DailyCheckin.created_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )


@router.get("/snapshots/{senior_id}", response_model=list[WellbeingSnapshotOut])
def get_wellbeing_history(senior_id: str, limit: int = 30, db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(WellbeingSnapshot)
            .where(WellbeingSnapshot.senior_id == senior_id)
            .order_by(WellbeingSnapshot.created_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )


@router.get("/alerts/{senior_id}", response_model=list[SafetyAlertOut])
def list_safety_alerts(senior_id: str, db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(SafetyAlert)
            .where(SafetyAlert.senior_id == senior_id)
            .order_by(SafetyAlert.created_at.desc())
        )
        .scalars()
        .all()
    )


@router.post("/sos", response_model=SafetyAlertOut, status_code=status.HTTP_201_CREATED)
def trigger_sos(payload: SOSRequest, db: Session = Depends(get_db)):
    senior = db.get(SeniorProfile, payload.senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    alert = SafetyAlert(
        senior_id=payload.senior_id,
        severity="critical",
        trigger_type="sos",
        title=f"Emergency SOS Triggered by {senior.preferred_name}",
        explanation=payload.note or "Senior tapped the Emergency SOS button in the MILO mobile app.",
        suggested_action="Call immediately and confirm safety with emergency contacts.",
        support_resource=TELE_MANAS_RESOURCE,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert


@router.patch("/alerts/{alert_id}/acknowledge", response_model=SafetyAlertOut)
def acknowledge_alert(alert_id: str, db: Session = Depends(get_db)):
    alert = db.get(SafetyAlert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = True
    db.commit()
    db.refresh(alert)
    return alert
