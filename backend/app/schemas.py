from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


LanguageCode = Literal["en", "kn"]
ResponseLength = Literal["short", "balanced", "warm_detailed"]
OrbExpression = Literal["calm", "laugh", "listen", "think", "care", "hop"]


class ConsentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    share_wellbeing_trends: bool
    share_checkin_history: bool
    share_safety_alerts: bool
    share_approved_memories: bool
    share_private_chats: bool


class ConsentUpdate(BaseModel):
    share_wellbeing_trends: bool | None = None
    share_checkin_history: bool | None = None
    share_safety_alerts: bool | None = None
    share_approved_memories: bool | None = None
    share_private_chats: bool | None = None


class CaregiverLinkCreate(BaseModel):
    caregiver_name: str = Field(..., min_length=1, max_length=120)
    relationship_label: str = Field(..., min_length=1, max_length=60)
    phone: str | None = None
    email: str | None = None


class CaregiverLinkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    caregiver_name: str
    relationship_label: str
    phone: str | None
    email: str | None
    access_code: str
    is_authorized: bool
    created_at: datetime


class SeniorCreate(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=120)
    preferred_name: str = Field(..., min_length=1, max_length=80)
    age: int | None = Field(default=None, ge=40, le=120)
    preferred_language: LanguageCode = "en"
    response_length: ResponseLength = "balanced"
    city: str | None = None
    interests: list[str] = Field(default_factory=list)
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None


class SeniorUpdate(BaseModel):
    preferred_name: str | None = None
    preferred_language: LanguageCode | None = None
    response_length: ResponseLength | None = None
    city: str | None = None
    interests: list[str] | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None


class SeniorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    full_name: str
    preferred_name: str
    age: int | None
    preferred_language: str
    response_length: str
    city: str | None
    interests: list[str]
    emergency_contact_name: str | None
    emergency_contact_phone: str | None
    created_at: datetime
    consent: ConsentOut | None = None
    caregivers: list[CaregiverLinkOut] = Field(default_factory=list)


class ChatRequest(BaseModel):
    senior_id: str
    message: str = Field(..., min_length=1, max_length=4000)
    language: LanguageCode | None = None
    screen_context: str = "chat"
    request_joke: bool = False


class ChatResponse(BaseModel):
    reply: str
    orb_expression: OrbExpression
    is_joke: bool
    safety_triggered: bool
    support_resource: str | None = None
    memory_saved: str | None = None
    story_candidate: dict | None = None
    used_memories: list[str] = Field(default_factory=list)
    turn_id: str


class VoiceConverseResponse(BaseModel):
    transcript: str = ""
    reply: str = ""
    orb_expression: OrbExpression = "listen"
    is_joke: bool = False
    safety_triggered: bool = False
    support_resource: str | None = None
    memory_saved: str | None = None
    story_candidate: dict | None = None
    used_memories: list[str] = Field(default_factory=list)
    turn_id: str = ""
    is_sleep: bool = False
    audio_base64: str | None = None


class VoiceSttJsonRequest(BaseModel):
    audio_base64: str = Field(..., min_length=8)
    filename: str = "voice.m4a"
    language: LanguageCode | None = None


class VoiceConverseJsonRequest(BaseModel):
    audio_base64: str = Field(..., min_length=8)
    filename: str = "voice.m4a"
    senior_id: str
    language: LanguageCode | None = None
    screen_context: str = "chat"


class WalkthroughResponse(BaseModel):
    screen: str
    guidance: str
    orb_expression: OrbExpression
    language: str


class ConversationTurnOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: str
    content: str
    language: str
    screen_context: str
    orb_expression: str
    is_joke: bool
    safety_flagged: bool
    created_at: datetime


class CheckinCreate(BaseModel):
    senior_id: str
    mood: Literal["Great", "Good", "Okay", "Not well", "Need support"]
    sleep_hours: float = Field(..., ge=0.0, le=18.0)
    sleep_quality: Literal["Restful", "Fair", "Restless"]
    notes: str | None = None


class CheckinOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    mood: str
    mood_score: int
    sleep_hours: float
    sleep_quality: str
    notes: str | None
    created_at: datetime


class WellbeingSnapshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    level: str
    composite_score: float
    mood_component: float
    sleep_component: float
    engagement_component: float
    explanation: str
    suggested_action: str
    disclaimer: str
    created_at: datetime


class CheckinResultOut(BaseModel):
    checkin: CheckinOut
    wellbeing: WellbeingSnapshotOut
    milo_response: str
    orb_expression: OrbExpression
    safety_alert_created: bool = False


class SafetyAlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    severity: str
    trigger_type: str
    title: str
    explanation: str
    suggested_action: str
    support_resource: str
    acknowledged: bool
    created_at: datetime


class SOSRequest(BaseModel):
    senior_id: str
    note: str | None = None


class MemoryStoryCreate(BaseModel):
    senior_id: str
    title: str = Field(..., min_length=1, max_length=140)
    story_text: str = Field(..., min_length=1, max_length=8000)
    era_or_tag: str = "Life Story"
    language: LanguageCode = "en"
    extracted_by_ai: bool = False
    approved_by_senior: bool = True
    shared_with_family: bool = False


class MemoryStoryUpdate(BaseModel):
    title: str | None = None
    story_text: str | None = None
    era_or_tag: str | None = None
    approved_by_senior: bool | None = None
    shared_with_family: bool | None = None


class MemoryStoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    title: str
    story_text: str
    era_or_tag: str
    language: str
    extracted_by_ai: bool
    approved_by_senior: bool
    shared_with_family: bool
    created_at: datetime
    updated_at: datetime


class ReminderCreate(BaseModel):
    senior_id: str
    category: Literal["medicine", "water", "walk", "family_call"]
    title: str = Field(..., min_length=1, max_length=120)
    scheduled_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")


class ReminderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    category: str
    title: str
    scheduled_time: str
    is_active: bool
    last_completed_at: datetime | None
    last_triggered_at: datetime | None
    created_at: datetime


class PuzzleSessionCreate(BaseModel):
    senior_id: str
    game_type: Literal["memory_match", "word_game", "sudoku", "trivia"]
    difficulty: Literal["gentle", "classic", "challenge"] = "gentle"
    moves_count: int = Field(default=0, ge=0)
    score: int = Field(default=0, ge=0)
    completed: bool = False
    duration_seconds: int = Field(default=0, ge=0)


class PuzzleSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    senior_id: str
    game_type: str
    difficulty: str
    moves_count: int
    score: int
    completed: bool
    duration_seconds: int
    created_at: datetime


class CaregiverDashboardOut(BaseModel):
    senior: SeniorOut
    consent: ConsentOut
    latest_wellbeing: WellbeingSnapshotOut | None
    wellbeing_history: list[WellbeingSnapshotOut]
    checkins: list[CheckinOut]
    alerts: list[SafetyAlertOut]
    shared_memories: list[MemoryStoryOut] = Field(default_factory=list)
    puzzle_stats: dict
    active_reminders: list[ReminderOut]
