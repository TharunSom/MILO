from datetime import datetime, timezone
import uuid
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base, EmbeddingVector


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class SeniorProfile(Base):
    __tablename__ = "senior_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    preferred_name: Mapped[str] = mapped_column(String(80), nullable=False)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    response_length: Mapped[str] = mapped_column(String(20), default="balanced", nullable=False)
    city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    interests: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    emergency_contact_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    consent: Mapped["ConsentSettings"] = relationship(
        back_populates="senior", uselist=False, cascade="all, delete-orphan"
    )
    caregivers: Mapped[list["CaregiverLink"]] = relationship(
        back_populates="senior", cascade="all, delete-orphan"
    )


class ConsentSettings(Base):
    __tablename__ = "consent_settings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), unique=True
    )
    share_wellbeing_trends: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    share_checkin_history: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    share_safety_alerts: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    share_approved_memories: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    share_private_chats: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    senior: Mapped[SeniorProfile] = relationship(back_populates="consent")


class CaregiverLink(Base):
    __tablename__ = "caregiver_links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE")
    )
    caregiver_name: Mapped[str] = mapped_column(String(120), nullable=False)
    relationship_label: Mapped[str] = mapped_column(String(60), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    email: Mapped[str | None] = mapped_column(String(120), nullable=True)
    access_code: Mapped[str] = mapped_column(String(32), nullable=False)
    is_authorized: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    senior: Mapped[SeniorProfile] = relationship(back_populates="caregivers")


class ConversationTurn(Base):
    __tablename__ = "conversation_turns"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # "user" | "assistant"
    content: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    screen_context: Mapped[str] = mapped_column(String(40), default="home", nullable=False)
    orb_expression: Mapped[str] = mapped_column(String(30), default="calm", nullable=False)
    is_joke: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    safety_flagged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class SemanticMemory(Base):
    __tablename__ = "semantic_memories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    category: Mapped[str] = mapped_column(String(40), default="personal", nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    importance: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingVector(768), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DailyCheckin(Base):
    __tablename__ = "daily_checkins"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    mood: Mapped[str] = mapped_column(String(30), nullable=False)  # Great/Good/Okay/Not well/Need support
    mood_score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    sleep_hours: Mapped[float] = mapped_column(Float, nullable=False)
    sleep_quality: Mapped[str] = mapped_column(String(30), nullable=False)  # Restful/Fair/Restless
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class WellbeingSnapshot(Base):
    __tablename__ = "wellbeing_snapshots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    level: Mapped[str] = mapped_column(String(20), nullable=False)  # Low | Medium | High
    composite_score: Mapped[float] = mapped_column(Float, nullable=False)  # 0..100
    mood_component: Mapped[float] = mapped_column(Float, nullable=False)
    sleep_component: Mapped[float] = mapped_column(Float, nullable=False)
    engagement_component: Mapped[float] = mapped_column(Float, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_action: Mapped[str] = mapped_column(Text, nullable=False)
    disclaimer: Mapped[str] = mapped_column(
        String(255),
        default="Supportive wellbeing indicator only — not a medical diagnosis.",
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class SafetyAlert(Base):
    __tablename__ = "safety_alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    severity: Mapped[str] = mapped_column(String(20), nullable=False)  # info | warning | critical
    trigger_type: Mapped[str] = mapped_column(String(40), nullable=False)  # distress_signal | sos | wellbeing_drop
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_action: Mapped[str] = mapped_column(Text, nullable=False)
    support_resource: Mapped[str] = mapped_column(
        String(255),
        default="Tele-MANAS 14416 (24/7 Free Mental Health Helpline, India)",
        nullable=False,
    )
    acknowledged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class MemoryLaneStory(Base):
    __tablename__ = "memory_lane_stories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    story_text: Mapped[str] = mapped_column(Text, nullable=False)
    era_or_tag: Mapped[str] = mapped_column(String(60), default="Life Story", nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    extracted_by_ai: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    approved_by_senior: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    shared_with_family: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class Reminder(Base):
    __tablename__ = "reminders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    category: Mapped[str] = mapped_column(String(30), nullable=False)  # medicine | water | walk | family_call
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    scheduled_time: Mapped[str] = mapped_column(String(10), nullable=False)  # HH:MM
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_triggered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PuzzleSession(Base):
    __tablename__ = "puzzle_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    senior_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("senior_profiles.id", ondelete="CASCADE"), index=True
    )
    game_type: Mapped[str] = mapped_column(String(30), nullable=False)  # memory_match | word_game | sudoku | trivia
    difficulty: Mapped[str] = mapped_column(String(20), default="gentle", nullable=False)
    moves_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
