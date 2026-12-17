from dataclasses import dataclass
import re
from sqlalchemy.orm import Session

from app.models import SafetyAlert

TELE_MANAS_RESOURCE = "Tele-MANAS 14416 (24/7 Free Mental Health Helpline, India) | Emergency: 112"

_CRITICAL_PATTERNS = [
    r"\b(want to die|kill myself|end my life|suicide|no reason to live|better off dead)\b",
    r"\b(chest pain|can'?t breathe|cannot breathe|fell down|severe pain|bleeding|stroke|heart attack)\b",
]

_WARNING_PATTERNS = [
    r"\b(very lonely|nobody cares|feel hopeless|worthless|crying all day|can'?t sleep at all)\b",
    r"\b(scared alone|need help badly|feeling depressed)\b",
]


@dataclass
class SafetyAssessment:
    triggered: bool
    severity: str  # info | warning | critical
    trigger_type: str
    title: str
    explanation: str
    suggested_action: str
    support_resource: str = TELE_MANAS_RESOURCE


def evaluate_safety_signals(message: str) -> SafetyAssessment:
    """Dedicated rule-based safety & distress evaluator separated from conversational banter."""
    text = message.lower().strip()

    for pattern in _CRITICAL_PATTERNS:
        if re.search(pattern, text):
            is_medical = any(
                k in text for k in ("chest pain", "breathe", "fell down", "bleeding", "heart")
            )
            return SafetyAssessment(
                triggered=True,
                severity="critical",
                trigger_type="distress_signal",
                title="Urgent Distress or Physical Safety Signal Detected",
                explanation=(
                    "A high-priority safety phrase was shared during conversation with Milo."
                ),
                suggested_action=(
                    "Call your loved one immediately to check in, and ensure emergency help (112) "
                    "or Tele-MANAS (14416) is within reach if needed."
                    if is_medical
                    else "Reach out warmly right away and offer gentle company or Tele-MANAS 14416 support."
                ),
            )

    for pattern in _WARNING_PATTERNS:
        if re.search(pattern, text):
            return SafetyAssessment(
                triggered=True,
                severity="warning",
                trigger_type="distress_signal",
                title="Emotional Distress Signal Detected",
                explanation=(
                    "The senior expressed strong loneliness, sadness, or emotional strain."
                ),
                suggested_action=(
                    "Schedule a warm voice/video call today and listen patiently without rushing."
                ),
            )

    return SafetyAssessment(
        triggered=False,
        severity="info",
        trigger_type="none",
        title="",
        explanation="",
        suggested_action="",
    )


def create_safety_alert(
    db: Session,
    senior_id: str,
    assessment: SafetyAssessment,
) -> SafetyAlert:
    alert = SafetyAlert(
        senior_id=senior_id,
        severity=assessment.severity,
        trigger_type=assessment.trigger_type,
        title=assessment.title,
        explanation=assessment.explanation,
        suggested_action=assessment.suggested_action,
        support_resource=assessment.support_resource,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert
