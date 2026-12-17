from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import MemoryLaneStory, SeniorProfile
from app.schemas import MemoryStoryCreate, MemoryStoryOut, MemoryStoryUpdate

router = APIRouter(prefix="/api/memories", tags=["memories"])


@router.get("/{senior_id}", response_model=list[MemoryStoryOut])
def list_stories(senior_id: str, db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(MemoryLaneStory)
            .where(MemoryLaneStory.senior_id == senior_id)
            .order_by(MemoryLaneStory.created_at.desc())
        )
        .scalars()
        .all()
    )


@router.post("", response_model=MemoryStoryOut, status_code=status.HTTP_201_CREATED)
def create_story(payload: MemoryStoryCreate, db: Session = Depends(get_db)):
    if db.get(SeniorProfile, payload.senior_id) is None:
        raise HTTPException(status_code=404, detail="Senior profile not found")

    story = MemoryLaneStory(**payload.model_dump())
    db.add(story)
    db.commit()
    db.refresh(story)
    return story


@router.patch("/{story_id}", response_model=MemoryStoryOut)
def update_story(story_id: str, payload: MemoryStoryUpdate, db: Session = Depends(get_db)):
    story = db.get(MemoryLaneStory, story_id)
    if story is None:
        raise HTTPException(status_code=404, detail="Story not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(story, field, value)
    db.commit()
    db.refresh(story)
    return story


@router.delete("/{story_id}")
def delete_story(story_id: str, db: Session = Depends(get_db)):
    story = db.get(MemoryLaneStory, story_id)
    if story is None:
        raise HTTPException(status_code=404, detail="Story not found")
    db.delete(story)
    db.commit()
    return {"deleted": True}
