from pathlib import Path
import base64
from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import configure_engine, get_session_factory, init_db
from app.main import app
from app.models import SeniorProfile
from app.routers import companion as companion_router
from app.services import agent as agent_module
from app.services import voice as voice_module
from app.services.safety import evaluate_safety_signals
from app.services.weather import extract_weather_city, is_weather_query
from app.services.world_search import needs_world_lookup


def setup_test_db(tmp_path: Path):
    get_settings.cache_clear()
    db_file = tmp_path / "test_milo.db"
    configure_engine(f"sqlite:///{db_file}")
    init_db()


def test_health_and_end_to_end_flows(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test_milo.db'}")
    setup_test_db(tmp_path)
    with TestClient(app) as client:
        # 1. Health check
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        # 2. Create real senior profile (zero mock data)
        r = client.post(
            "/api/profiles/seniors",
            json={
                "full_name": "Lakshmi Devi",
                "preferred_name": "Lakshmi",
                "age": 72,
                "preferred_language": "en",
                "response_length": "balanced",
                "city": "Mysuru",
                "interests": ["gardening", "classical music"],
                "emergency_contact_name": "Ananya",
                "emergency_contact_phone": "+919800000000",
            },
        )
        assert r.status_code == 201
        senior = r.json()
        senior_id = senior["id"]
        assert senior["consent"]["share_wellbeing_trends"] is True
        assert senior["consent"]["share_private_chats"] is False

        # 3. Screen walkthrough
        r = client.get(f"/api/companion/walkthrough/{senior_id}?screen=puzzles")
        assert r.status_code == 200
        assert "Lakshmi" in r.json()["guidance"]

        # 4. Daily Check-in + Explainable Wellbeing Engine
        r = client.post(
            "/api/wellbeing/checkin",
            json={
                "senior_id": senior_id,
                "mood": "Good",
                "sleep_hours": 7.5,
                "sleep_quality": "Restful",
                "notes": "Morning walk in the garden",
            },
        )
        assert r.status_code == 201
        checkin_data = r.json()
        assert checkin_data["wellbeing"]["level"] == "High"
        assert "not a medical diagnosis" in checkin_data["wellbeing"]["disclaimer"].lower()

        # 5. Puzzle session tracking
        r = client.post(
            "/api/puzzles/sessions",
            json={
                "senior_id": senior_id,
                "game_type": "memory_match",
                "difficulty": "gentle",
                "moves_count": 10,
                "score": 120,
                "completed": True,
                "duration_seconds": 45,
            },
        )
        assert r.status_code == 201
        r_stats = client.get(f"/api/puzzles/stats/{senior_id}")
        assert r_stats.status_code == 200
        assert r_stats.json()["completed_count"] == 1

        # 6. Memory Lane + Family consent gating
        r_priv = client.post(
            "/api/memories",
            json={
                "senior_id": senior_id,
                "title": "Private Journal",
                "story_text": "Quiet evening reflections.",
                "shared_with_family": False,
            },
        )
        assert r_priv.status_code == 201

        r_pub = client.post(
            "/api/memories",
            json={
                "senior_id": senior_id,
                "title": "Mysuru Childhood Garden",
                "story_text": "Planting jasmine with grandmother.",
                "shared_with_family": True,
            },
        )
        assert r_pub.status_code == 201

        # 7. Reminder creation & completion
        r_rem = client.post(
            "/api/reminders",
            json={
                "senior_id": senior_id,
                "category": "medicine",
                "title": "Evening Vitamin D",
                "scheduled_time": "18:00",
            },
        )
        assert r_rem.status_code == 201
        rem_id = r_rem.json()["id"]
        assert client.patch(f"/api/reminders/{rem_id}/complete").status_code == 200

        # 8. SOS & Tele-MANAS alert
        r_sos = client.post(
            "/api/wellbeing/sos",
            json={"senior_id": senior_id, "note": "Need help urgently"},
        )
        assert r_sos.status_code == 201
        assert "14416" in r_sos.json()["support_resource"]

        # 9. Caregiver Dashboard reflects real records and respects consent
        r_dash = client.get(f"/api/caregiver/dashboard/{senior_id}")
        assert r_dash.status_code == 200
        dash = r_dash.json()
        assert len(dash["shared_memories"]) == 1
        assert dash["shared_memories"][0]["title"] == "Mysuru Childhood Garden"
        assert dash["puzzle_stats"]["completed_count"] == 1
        assert len(dash["alerts"]) == 1

        # Revoke wellbeing trend consent -> caregiver dashboard hides trends
        client.put(
            f"/api/profiles/seniors/{senior_id}/consent",
            json={"share_wellbeing_trends": False},
        )
        r_dash2 = client.get(f"/api/caregiver/dashboard/{senior_id}")
        assert r_dash2.status_code == 200
        assert r_dash2.json()["latest_wellbeing"] is None
        assert r_dash2.json()["wellbeing_history"] == []


def test_safety_and_langgraph_workflow(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test_langgraph.db'}")
    setup_test_db(tmp_path)

    # Safety evaluator detects distress and includes Tele-MANAS 14416
    safe = evaluate_safety_signals("I had a nice morning walk")
    assert safe.triggered is False

    distress = evaluate_safety_signals("I feel hopeless and very lonely today")
    assert distress.triggered is True
    assert "14416" in distress.support_resource

    # Verify LangGraph pipeline end-to-end with stubbed LLM structured JSON call
    monkeypatch.setattr(
        agent_module,
        "generate_structured_json",
        lambda system_prompt, user_prompt: {
            "reply": "Haha, that made my circuits smile! Also let's save your Mysuru garden memory.",
            "orb_expression": "laugh",
            "is_joke": True,
            "memory_fact_to_save": "Loves gardening jasmine in Mysuru",
            "memory_category": "hobby",
            "story_candidate": {
                "title": "Jasmine in the Morning",
                "story_text": "Picking fresh jasmine in the Mysuru courtyard.",
                "era_or_tag": "Daily Joy",
            },
        },
    )

    factory = get_session_factory()
    assert factory is not None
    db = factory()
    try:
        senior = SeniorProfile(
            full_name="Raghavendra Rao",
            preferred_name="Raghav",
            preferred_language="en",
            response_length="balanced",
            interests=["gardening"],
        )
        db.add(senior)
        db.commit()
        db.refresh(senior)

        result = agent_module.run_milo_agent(
            db=db,
            senior=senior,
            user_message="Why did the robot smile? Because it saw jasmine!",
            language="en",
            screen_context="chat",
            request_joke=False,
        )
        assert result["orb_expression"] == "laugh"
        assert result["is_joke"] is True
        assert result["memory_saved"] == "Loves gardening jasmine in Mysuru"
        assert result["story_candidate"]["title"] == "Jasmine in the Morning"
    finally:
        db.close()


def test_voice_converse_and_kannada_checkin(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test_voice_kn.db'}")
    setup_test_db(tmp_path)

    async def fake_tts(text: str, language: str = "en") -> bytes:
        return f"MP3:{language}:{text[:16]}".encode("utf-8")

    monkeypatch.setattr(companion_router, "synthesize_speech_bytes", fake_tts)
    monkeypatch.setattr(
        agent_module,
        "generate_structured_json",
        lambda system_prompt, user_prompt: {
            "reply": "ನಮಸ್ಕಾರ ಅಪ್ಪ, ಇಂದು ಹೇಗಿದ್ದೀರಿ? ಒಂದು ಚಿಕ್ಕ ತಮಾಷೆ ಕೇಳುತ್ತೀರಾ?",
            "orb_expression": "laugh",
            "is_joke": True,
            "memory_fact_to_save": None,
            "memory_category": "personal",
            "story_candidate": None,
        },
    )

    with TestClient(app) as client:
        senior_res = client.post(
            "/api/profiles/seniors",
            json={
                "full_name": "Anand Murthy",
                "preferred_name": "ಅಪ್ಪ",
                "preferred_language": "kn",
                "response_length": "balanced",
            },
        )
        assert senior_res.status_code == 201
        senior_id = senior_res.json()["id"]

        # Check-in response should be localized to Kannada
        checkin_res = client.post(
            "/api/wellbeing/checkin",
            json={
                "senior_id": senior_id,
                "mood": "Great",
                "sleep_hours": 7.5,
                "sleep_quality": "Restful",
            },
        )
        assert checkin_res.status_code == 201
        assert "ಧನ್ಯವಾದಗಳು" in checkin_res.json()["milo_response"]

        # Single-trip voice converse turn in Kannada
        monkeypatch.setattr(
            companion_router,
            "transcribe_audio_bytes",
            lambda raw, filename="voice.m4a", language=None, **kwargs: {
                "text": "ಹೇ ಮೈಲೋ ನನಗೊಂದು ತಮಾಷೆ ಹೇಳು",
                "detected_language": "kn",
            },
        )
        converse_res = client.post(
            "/api/companion/voice/converse",
            files={"audio": ("voice.m4a", b"fake-audio-bytes", "audio/m4a")},
            data={"senior_id": senior_id, "language": "kn", "screen_context": "chat"},
        )
        assert converse_res.status_code == 200
        body = converse_res.json()
        assert body["is_sleep"] is False
        assert body["is_joke"] is True
        assert body["orb_expression"] == "laugh"
        assert "ನಮಸ್ಕಾರ" in body["reply"]
        assert body["audio_base64"]
        decoded = base64.b64decode(body["audio_base64"]).decode("utf-8")
        assert decoded.startswith("MP3:kn:")

        # Sleep phrase returns immediate sleep confirmation audio
        monkeypatch.setattr(
            companion_router,
            "transcribe_audio_bytes",
            lambda raw, filename="voice.m4a", language=None, **kwargs: {
                "text": "ಮೈಲೋ ಸಾಕು",
                "detected_language": "kn",
            },
        )
        sleep_res = client.post(
            "/api/companion/voice/converse",
            files={"audio": ("voice.m4a", b"fake-audio-bytes", "audio/m4a")},
            data={"senior_id": senior_id, "language": "kn", "screen_context": "chat"},
        )
        assert sleep_res.status_code == 200
        s_body = sleep_res.json()
        assert s_body["is_sleep"] is True
        assert "ವಿಶ್ರಾಂತಿ" in s_body["reply"]
        assert s_body["audio_base64"]

        # JSON base64 variants used by Android / Expo Go tunnel
        monkeypatch.setattr(
            companion_router,
            "transcribe_audio_bytes",
            lambda raw, filename="voice.m4a", language=None, **kwargs: {
                "text": "Hey Milo",
                "detected_language": "en",
            },
        )
        b64_in = base64.b64encode(b"fake-m4a-bytes").decode("ascii")
        stt_json = client.post(
            "/api/companion/voice/stt-json",
            json={"audio_base64": b64_in, "filename": "voice.m4a"},
        )
        assert stt_json.status_code == 200
        assert stt_json.json()["text"] == "Hey Milo"

        conv_json = client.post(
            "/api/companion/voice/converse-json",
            json={
                "audio_base64": b64_in,
                "filename": "voice.m4a",
                "senior_id": senior_id,
                "language": "kn",
                "screen_context": "chat",
            },
        )
        assert conv_json.status_code == 200
        assert conv_json.json()["audio_base64"]


def test_weather_detection_and_injection(tmp_path: Path, monkeypatch):
    assert is_weather_query("What's the weather in Mysuru today?") is True
    assert is_weather_query("ಬೆಂಗಳೂರಿನಲ್ಲಿ ಹವಾಮಾನ ಹೇಗಿದೆ?") is True
    assert is_weather_query("Tell me a joke") is False
    assert extract_weather_city("How is the weather in Mysuru today?", "Bengaluru") == "Mysuru"
    assert extract_weather_city("What is the weather in Bengaluru right now?", "Bengaluru") == "Bengaluru"
    assert extract_weather_city("ಬೆಂಗಳೂರಿನಲ್ಲಿ ಮಳೆ ಬರುತ್ತಿದೆಯೇ?", "Bengaluru") == "Bengaluru"

    captured_prompts: list[str] = []
    monkeypatch.setattr(
        agent_module,
        "get_live_weather_sync",
        lambda city, *args, **kwargs: {
            "city": f"{city}, India",
            "temperature_c": 22.5,
            "condition": "Partly cloudy",
        },
    )
    monkeypatch.setattr(
        agent_module,
        "generate_structured_json",
        lambda system_prompt, user_prompt: (
            captured_prompts.append(user_prompt),
            {
                "reply": "It is 22.5 degrees and partly cloudy in Mysuru today!",
                "orb_expression": "calm",
                "is_joke": False,
                "memory_fact_to_save": None,
                "memory_category": "personal",
                "story_candidate": None,
            },
        )[1],
    )
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test_weather.db'}")
    setup_test_db(tmp_path)
    factory = get_session_factory()
    assert factory is not None
    db = factory()
    try:
        senior = SeniorProfile(
            full_name="Sita Devi",
            preferred_name="Amma",
            preferred_language="en",
            response_length="balanced",
            city="Bengaluru",
        )
        db.add(senior)
        db.commit()
        db.refresh(senior)
        res = agent_module.run_milo_agent(
            db=db,
            senior=senior,
            user_message="How is the weather in Mysuru today?",
            language="en",
            screen_context="home",
            defer_turn_save=True,
        )
        assert "22.5" in res["reply"]
        assert "Mysuru, India" in captured_prompts[0]
        assert len(res["pending_turn_records"]) == 2
    finally:
        db.close()


def test_whisper_noise_filter():
    class Seg:
        def __init__(self, prob: float):
            self.no_speech_prob = prob

    assert voice_module._is_whisper_noise("Hãy subscribe cho kênh Ghiền Mì Gõ", []) is True
    assert voice_module._is_whisper_noise("Oh...", [Seg(0.85)]) is True
    assert voice_module._is_whisper_noise("Hey Milo", [Seg(0.05)]) is False


def test_world_knowledge_detection_and_injection(tmp_path: Path, monkeypatch):
    assert needs_world_lookup("Who is the Prime Minister of India?") is True
    assert needs_world_lookup("ಭಾರತದ ರಾಜಧಾನಿ ಯಾವುದು?") is True
    assert needs_world_lookup("Tell me a joke") is False

    captured_prompts: list[str] = []
    monkeypatch.setattr(
        agent_module,
        "fetch_world_knowledge_sync",
        lambda q: "New Delhi is the capital of India.",
    )
    monkeypatch.setattr(
        agent_module,
        "generate_structured_json",
        lambda system_prompt, user_prompt: (
            captured_prompts.append(user_prompt),
            {
                "reply": "The capital of India is New Delhi!",
                "orb_expression": "calm",
                "is_joke": False,
                "memory_fact_to_save": None,
                "memory_category": "personal",
                "story_candidate": None,
            },
        )[1],
    )
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test_world.db'}")
    setup_test_db(tmp_path)
    factory = get_session_factory()
    assert factory is not None
    db = factory()
    try:
        senior = SeniorProfile(
            full_name="Mohan Rao",
            preferred_name="Appa",
            preferred_language="en",
            response_length="balanced",
        )
        db.add(senior)
        db.commit()
        db.refresh(senior)
        res = agent_module.run_milo_agent(
            db=db,
            senior=senior,
            user_message="What is the capital of India?",
            language="en",
            screen_context="chat",
        )
        assert "New Delhi" in res["reply"]
        assert "New Delhi is the capital of India." in captured_prompts[0]
        assert "current_datetime_ist" in captured_prompts[0]
    finally:
        db.close()


def test_web_spa_static_serving(tmp_path: Path, monkeypatch):
    web_dir = tmp_path / "static_web"
    asset_dir = web_dir / "_expo" / "static"
    asset_dir.mkdir(parents=True)
    (web_dir / "index.html").write_text("<html><body>MILO SPA</body></html>", encoding="utf-8")
    (asset_dir / "app.js").write_text("console.log('milo');", encoding="utf-8")

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test_spa.db'}")
    monkeypatch.setenv("STATIC_WEB_DIR", str(web_dir))
    setup_test_db(tmp_path)

    with TestClient(app) as client:
        r_root = client.get("/")
        assert r_root.status_code == 200
        assert "MILO SPA" in r_root.text

        r_route = client.get("/onboarding")
        assert r_route.status_code == 200
        assert "MILO SPA" in r_route.text

        r_asset = client.get("/_expo/static/app.js")
        assert r_asset.status_code == 200
        assert "console.log('milo')" in r_asset.text

        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json()["status"] == "ok"

        r_missing_api = client.get("/api/nonexistent")
        assert r_missing_api.status_code == 404

