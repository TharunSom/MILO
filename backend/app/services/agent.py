import json
import random
from datetime import datetime, timedelta, timezone
from typing import Any, TypedDict
from langgraph.graph import END, START, StateGraph
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ConversationTurn, SeniorProfile, WellbeingSnapshot, new_uuid
from app.services.llm import generate_structured_json
from app.services.memory import retrieve_relevant_memories, save_semantic_memory
from app.services.safety import (
    TELE_MANAS_RESOURCE,
    create_safety_alert,
    evaluate_safety_signals,
)
from app.services.weather import extract_weather_city, get_live_weather_sync, is_weather_query
from app.services.world_search import fetch_world_knowledge_sync, needs_world_lookup

_JOKE_TOPICS = (
    "morning filter coffee or masala chai",
    "Bengaluru or city traffic and auto-rickshaws",
    "cricket and neighborhood sports",
    "grandchildren and smartphone mixups",
    "clever wordplay and puns",
    "Indian food, mangoes, and kitchen surprises",
    "funny pets, dogs, or pigeons",
    "trains, buses, and family vacations",
    "gardening and unpredictable weather",
    "spectacles, doctors, and forgetting where keys are",
)


class MiloAgentState(TypedDict, total=False):
    senior_id: str
    user_message: str
    language: str
    screen_context: str
    request_joke: bool
    senior_name: str
    response_length: str
    interests: list[str]
    city: str | None
    safety_triggered: bool
    safety_severity: str
    support_resource: str | None
    recalled_memories: list[str]
    recent_history: list[dict[str, str]]
    latest_wellbeing: str | None
    live_weather: dict[str, Any] | None
    world_knowledge: str | None
    joke_topic: str | None
    reply: str
    orb_expression: str
    is_joke: bool
    memory_fact_to_save: str | None
    memory_category: str
    story_candidate: dict[str, str] | None
    user_turn_id: str
    assistant_turn_id: str
    pending_turn_records: list[dict[str, Any]]


def run_milo_agent(
    db: Session,
    senior: SeniorProfile,
    user_message: str,
    language: str,
    screen_context: str,
    request_joke: bool = False,
    defer_semantic_save: bool = False,
    defer_turn_save: bool = False,
) -> dict[str, Any]:
    """Execute the LangGraph multi-node workflow for MILO."""

    def safety_guard_node(state: MiloAgentState) -> MiloAgentState:
        assessment = evaluate_safety_signals(state["user_message"])
        if assessment.triggered:
            create_safety_alert(db, state["senior_id"], assessment)
            return {
                "safety_triggered": True,
                "safety_severity": assessment.severity,
                "support_resource": assessment.support_resource,
            }
        return {
            "safety_triggered": False,
            "safety_severity": "info",
            "support_resource": None,
        }

    def memory_recall_node(state: MiloAgentState) -> MiloAgentState:
        semantic = retrieve_relevant_memories(db, state["senior_id"], state["user_message"], limit=5)
        recalled = [f"[{m.category}] {m.summary}" for m in semantic]

        turns = list(
            db.execute(
                select(ConversationTurn)
                .where(ConversationTurn.senior_id == state["senior_id"])
                .order_by(ConversationTurn.created_at.desc())
                .limit(6)
            )
            .scalars()
            .all()
        )
        turns.reverse()
        history = [{"role": t.role, "content": t.content} for t in turns]

        snap = (
            db.execute(
                select(WellbeingSnapshot)
                .where(WellbeingSnapshot.senior_id == state["senior_id"])
                .order_by(WellbeingSnapshot.created_at.desc())
                .limit(1)
            )
            .scalars()
            .first()
        )
        wellbeing_str = (
            f"{snap.level} ({snap.composite_score}/100): {snap.explanation}"
            if snap is not None
            else None
        )

        live_weather = (
            get_live_weather_sync(
                extract_weather_city(state["user_message"], state.get("city")),
                fallback_city=state.get("city") or "Bengaluru",
            )
            if is_weather_query(state["user_message"])
            else None
        )
        world_knowledge = (
            fetch_world_knowledge_sync(state["user_message"])
            if live_weather is None and needs_world_lookup(state["user_message"])
            else None
        )
        msg_lower = state["user_message"].lower()
        wants_joke = state["request_joke"] or any(
            k in msg_lower for k in ("joke", "funny", "laugh", "ತಮಾಷೆ", "ಹಾಸ್ಯ", "ನಗು")
        )
        joke_topic = random.choice(_JOKE_TOPICS) if wants_joke else None

        return {
            "recalled_memories": recalled,
            "recent_history": history,
            "latest_wellbeing": wellbeing_str,
            "live_weather": live_weather,
            "world_knowledge": world_knowledge,
            "joke_topic": joke_topic,
        }

    def companion_respond_node(state: MiloAgentState) -> MiloAgentState:
        lang_label = (
            "Simple, natural everyday spoken Kannada script (ಕನ್ನಡ ಲಿಪಿಯಲ್ಲಿ)"
            if state["language"] == "kn"
            else "English"
        )
        length_guide = {
            "short": "Keep replies crisp (1 warm sentence, under 18 words) for instant spoken back-and-forth.",
            "balanced": "Keep replies natural and snappy (1 to 2 spoken sentences, ~15-32 words) so voice interaction feels fast and lively.",
            "warm_detailed": "Give thoughtful, warm replies (2 to 3 sentences, ~35-55 words).",
        }.get(
            state.get("response_length", "balanced"),
            "Keep replies natural and snappy (1 to 2 spoken sentences).",
        )

        lang_instruction = (
            "CRITICAL LANGUAGE RULE: Reply strictly in simple, natural everyday spoken Kannada script (ಕನ್ನಡ ಲಿಪಿಯಲ್ಲಿ). "
            "Do NOT reply in English unless the user explicitly asks to translate or speak in English.\n\n"
            if state["language"] == "kn"
            else "Reply in natural, warm spoken English.\n\n"
        )
        system_prompt = (
            "You are MILO, a warm, witty, emotionally aware AI companion for senior citizens. "
            "Speak in natural, friendly spoken sentences suitable for reading aloud (no markdown formatting, "
            "asterisks, or bullet lists). Keep conversation flowing naturally like talking live with a close friend, "
            "and never sound like a generic customer-support chatbot.\n"
            + lang_instruction
            + "PERSONALITY & SPECIAL BEHAVIORS:\n"
            "- If the user tells a joke, pun, or something playful, laugh warmly right away (e.g., 'Haha, I love that!'), "
            "react specifically to the punchline, and set orb_expression='laugh' and is_joke=true.\n"
            "- If request_joke is true or joke_topic_suggestion is provided or the user asks for a joke, tell a genuinely funny, original "
            "everyday-world joke (family, food, filter coffee/tea, traffic, cricket, pets, travel, weather, wordplay, smartphone mixups). "
            "Vary topics widely every time and do NOT tell robot jokes unless the user explicitly asks for a robot joke. Set orb_expression='laugh' and is_joke=true.\n"
            "- If live_weather is provided in Context JSON, directly share the accurate real temperature (°C), sky condition, "
            "and today's high/low or rain advice naturally in your answer.\n"
            "- If world_knowledge is provided in Context JSON (or for any outside-world question about news, sports, prices, places, history, festivals, "
            "or general facts), use it along with your broad knowledge and current_datetime_ist to give a helpful, accurate real-world answer.\n"
            "- If safety_triggered is true, set orb_expression='care', respond with deep warmth and zero judgment, "
            "and gently include Tele-MANAS 14416 (and 112 for physical emergencies).\n"
            "- If the user shares a meaningful personal memory or life story (childhood, family, career, travel, festival), "
            "populate story_candidate so they can save it to Memory Lane.\n"
            "- If the user shares a durable personal preference, family detail, or hobby, summarize it concisely in memory_fact_to_save.\n\n"
            "Return STRICT JSON matching this exact schema:\n"
            '{"reply": string, "orb_expression": "calm"|"laugh"|"listen"|"think"|"care"|"hop", '
            '"is_joke": boolean, "memory_fact_to_save": string|null, '
            '"memory_category": "family"|"hobby"|"routine"|"personal", '
            '"story_candidate": {"title": string, "story_text": string, "era_or_tag": string}|null}'
        )

        ist_now = datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime(
            "%A, %d %b %Y, %I:%M %p IST"
        )
        context_block = {
            "senior_preferred_name": state["senior_name"],
            "city": state.get("city"),
            "interests": state.get("interests", []),
            "current_datetime_ist": ist_now,
            "language": lang_label,
            "response_length_instruction": length_guide,
            "current_app_screen": state["screen_context"],
            "request_joke": state["request_joke"],
            "joke_topic_suggestion": state.get("joke_topic"),
            "live_weather": state.get("live_weather"),
            "world_knowledge": state.get("world_knowledge"),
            "safety_triggered": state.get("safety_triggered", False),
            "support_resource": state.get("support_resource"),
            "recalled_semantic_memories": state.get("recalled_memories", []),
            "latest_wellbeing": state.get("latest_wellbeing"),
            "recent_conversation": state.get("recent_history", []),
            "current_user_message": state["user_message"],
        }

        result = generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=f"Context JSON:\n{json.dumps(context_block, ensure_ascii=False, separators=(',', ':'))}",
        )

        reply = str(result.get("reply") or "").strip()
        if not reply:
            reply = (
                "ನಾನು ನಿಮ್ಮ ಜೊತೆಗೇ ಇದ್ದೇನೆ. ದಯವಿಟ್ಟು ಇನ್ನಷ್ಟು ಹೇಳಿ!"
                if state["language"] == "kn"
                else "I'm right here with you. Tell me more whenever you'd like!"
            )

        orb_exp = str(result.get("orb_expression") or "calm")
        if orb_exp not in ("calm", "laugh", "listen", "think", "care", "hop"):
            orb_exp = "calm"
        if state.get("safety_triggered"):
            orb_exp = "care"
            if "14416" not in reply:
                reply = f"{reply}\n\nSupport resource: {TELE_MANAS_RESOURCE}"

        is_joke = bool(result.get("is_joke", False))
        if state["request_joke"] and not state.get("safety_triggered"):
            orb_exp = "laugh"
            is_joke = True

        mem_fact = result.get("memory_fact_to_save")
        mem_cat = str(result.get("memory_category") or "personal")
        story = result.get("story_candidate")
        if not isinstance(story, dict) or not story.get("title") or not story.get("story_text"):
            story = None

        return {
            "reply": reply,
            "orb_expression": orb_exp,
            "is_joke": is_joke,
            "memory_fact_to_save": str(mem_fact).strip() if mem_fact else None,
            "memory_category": mem_cat,
            "story_candidate": story,
        }

    def memory_persist_node(state: MiloAgentState) -> MiloAgentState:
        user_id = new_uuid()
        assistant_id = new_uuid()
        turn_records = [
            {
                "id": user_id,
                "senior_id": state["senior_id"],
                "role": "user",
                "content": state["user_message"],
                "language": state["language"],
                "screen_context": state["screen_context"],
                "orb_expression": "listen",
                "is_joke": False,
                "safety_flagged": state.get("safety_triggered", False),
            },
            {
                "id": assistant_id,
                "senior_id": state["senior_id"],
                "role": "assistant",
                "content": state["reply"],
                "language": state["language"],
                "screen_context": state["screen_context"],
                "orb_expression": state["orb_expression"],
                "is_joke": state.get("is_joke", False),
                "safety_flagged": state.get("safety_triggered", False),
            },
        ]

        if defer_turn_save:
            return {
                "user_turn_id": user_id,
                "assistant_turn_id": assistant_id,
                "pending_turn_records": turn_records,
            }

        db.add(ConversationTurn(**turn_records[0]))
        db.add(ConversationTurn(**turn_records[1]))
        db.commit()

        if (
            not defer_semantic_save
            and state.get("memory_fact_to_save")
            and not state.get("safety_triggered")
        ):
            save_semantic_memory(
                db=db,
                senior_id=state["senior_id"],
                summary=state["memory_fact_to_save"],
                category=state.get("memory_category", "personal"),
                importance=4,
            )

        return {
            "user_turn_id": user_id,
            "assistant_turn_id": assistant_id,
            "pending_turn_records": [],
        }

    graph = StateGraph(MiloAgentState)
    graph.add_node("safety_guard", safety_guard_node)
    graph.add_node("memory_recall", memory_recall_node)
    graph.add_node("companion_respond", companion_respond_node)
    graph.add_node("memory_persist", memory_persist_node)

    graph.add_edge(START, "safety_guard")
    graph.add_edge("safety_guard", "memory_recall")
    graph.add_edge("memory_recall", "companion_respond")
    graph.add_edge("companion_respond", "memory_persist")
    graph.add_edge("memory_persist", END)

    compiled = graph.compile()
    final_state = compiled.invoke(
        {
            "senior_id": senior.id,
            "user_message": user_message,
            "language": language,
            "screen_context": screen_context,
            "request_joke": request_joke,
            "senior_name": senior.preferred_name,
            "response_length": senior.response_length,
            "interests": senior.interests or [],
            "city": senior.city,
        }
    )

    out = {
        "reply": final_state["reply"],
        "orb_expression": final_state["orb_expression"],
        "is_joke": final_state["is_joke"],
        "safety_triggered": final_state.get("safety_triggered", False),
        "support_resource": final_state.get("support_resource"),
        "memory_saved": final_state.get("memory_fact_to_save"),
        "memory_category": final_state.get("memory_category", "personal"),
        "story_candidate": final_state.get("story_candidate"),
        "used_memories": final_state.get("recalled_memories", []),
        "turn_id": final_state["assistant_turn_id"],
    }
    if defer_turn_save:
        out["pending_turn_records"] = final_state.get("pending_turn_records", [])
    return out
