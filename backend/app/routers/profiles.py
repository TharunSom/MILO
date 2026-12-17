import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import CaregiverLink, ConsentSettings, SeniorProfile
from app.schemas import (
    CaregiverLinkCreate,
    CaregiverLinkOut,
    ConsentOut,
    ConsentUpdate,
    SeniorCreate,
    SeniorOut,
    SeniorUpdate,
)

router = APIRouter(prefix="/api/profiles", tags=["profiles"])


@router.get("/seniors", response_model=list[SeniorOut])
def list_seniors(db: Session = Depends(get_db)):
    stmt = (
        select(SeniorProfile)
        .options(selectinload(SeniorProfile.consent), selectinload(SeniorProfile.caregivers))
        .order_by(SeniorProfile.created_at.desc())
    )
    return list(db.execute(stmt).scalars().all())


@router.post("/seniors", response_model=SeniorOut, status_code=status.HTTP_201_CREATED)
def create_senior(payload: SeniorCreate, db: Session = Depends(get_db)):
    senior = SeniorProfile(**payload.model_dump())
    db.add(senior)
    db.flush()

    consent = ConsentSettings(senior_id=senior.id)
    db.add(consent)
    db.commit()

    stmt = (
        select(SeniorProfile)
        .where(SeniorProfile.id == senior.id)
        .options(selectinload(SeniorProfile.consent), selectinload(SeniorProfile.caregivers))
    )
    return db.execute(stmt).scalar_one()


@router.get("/seniors/{senior_id}", response_model=SeniorOut)
def get_senior(senior_id: str, db: Session = Depends(get_db)):
    stmt = (
        select(SeniorProfile)
        .where(SeniorProfile.id == senior_id)
        .options(selectinload(SeniorProfile.consent), selectinload(SeniorProfile.caregivers))
    )
    senior = db.execute(stmt).scalar_one_or_none()
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")
    return senior


@router.patch("/seniors/{senior_id}", response_model=SeniorOut)
def update_senior(senior_id: str, payload: SeniorUpdate, db: Session = Depends(get_db)):
    senior = db.get(SeniorProfile, senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(senior, field, value)
    db.commit()

    return get_senior(senior_id, db)


@router.put("/seniors/{senior_id}/consent", response_model=ConsentOut)
def update_consent(senior_id: str, payload: ConsentUpdate, db: Session = Depends(get_db)):
    consent = (
        db.execute(select(ConsentSettings).where(ConsentSettings.senior_id == senior_id))
        .scalar_one_or_none()
    )
    if consent is None:
        raise HTTPException(status_code=404, detail="Consent settings not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(consent, field, value)
    db.commit()
    db.refresh(consent)
    return consent


@router.post(
    "/seniors/{senior_id}/caregivers",
    response_model=CaregiverLinkOut,
    status_code=status.HTTP_201_CREATED,
)
def add_caregiver(
    senior_id: str, payload: CaregiverLinkCreate, db: Session = Depends(get_db)
):
    senior = db.get(SeniorProfile, senior_id)
    if senior is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    code = f"MILO-{secrets.token_hex(2).upper()}"
    link = CaregiverLink(
        senior_id=senior_id,
        access_code=code,
        **payload.model_dump(),
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return link
