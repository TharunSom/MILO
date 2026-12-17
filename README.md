# MILO — AI-Powered Wellbeing Monitoring & Loneliness Support System

MILO is a multilingual (English first, Kannada-ready) senior citizen companion and caregiver wellbeing platform featuring:
- **Senior Mobile App (`mobile/`)**: Expo + React Native + TypeScript with a live animated MILO AI Orb, voice conversations, daily mood & sleep check-ins, Memory Lane life-story book, 4 puzzle games, reminders, and SOS safety support.
- **Caregiver Web Dashboard (`web/`)**: React + Vite + Recharts + Motion dashboard showing consent-gated wellbeing trends, explainable status changes, safety alerts (including Tele-MANAS `14416`), and shared Memory Lane stories.
- **AI & Wellbeing Backend (`backend/`)**: FastAPI + SQLAlchemy + PostgreSQL (`pgvector`) + LangGraph + APScheduler + Gemini (`gemini-4-hydrogen` + `3.5-flash` / `3.5-flash-lite` fallbacks) + Groq Whisper STT + ElevenLabs TTS.

---

## 1. First-Time Setup (On a New / Friend's PC)

### Prerequisites
- Python **3.11+**
- Node.js **20+** and `npm`
- **Expo Go** app installed on your phone

### A. Backend Setup (`backend/`)
1. Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
   - `DATABASE_URL` — PostgreSQL + `pgvector` connection string from [Neon](https://neon.tech)
   - `GEMINI_API_KEY` — From [Google AI Studio](https://aistudio.google.com)
   - `GROQ_API_KEY` — From [Groq](https://console.groq.com) (for Whisper STT)
   - `ELEVENLABS_API_KEY` — From [ElevenLabs](https://elevenlabs.io) (optional; for near-human TTS voice)
2. Create a Python virtual environment and install dependencies:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\pip install -r requirements.txt
   ```

### B. Caregiver Web Dashboard Setup (`web/`)
```powershell
cd web
npm install
```
*(Optional: copy `web/.env.example` to `web/.env` if your backend runs on a non-default host/port.)*

### C. Senior Mobile App Setup (`mobile/`)
1. Copy `mobile/.env.example` to `mobile/.env` and set `EXPO_PUBLIC_API_URL` to **your PC's local Wi-Fi IPv4 address** (find it with `ipconfig` on Windows):
   ```env
   EXPO_PUBLIC_API_URL=http://<YOUR_PC_LAN_IP>:8000
   ```
2. Install packages:
   ```powershell
   cd mobile
   npm install
   ```

---

## 2. Run Locally (3 Terminals)

### Terminal 1 — Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Terminal 2 — Caregiver Web Dashboard (`http://localhost:5173`)
```powershell
cd web
npm run dev
```

### Terminal 3 — Senior Mobile App (Scan QR in Expo Go)
If your phone and PC are on the **same Wi-Fi**:
```powershell
cd mobile
$env:REACT_NATIVE_PACKAGER_HOSTNAME="<YOUR_PC_LAN_IP>"
npx expo start
```
If you need a tunnel across networks (no Expo login required):
```powershell
cd mobile
npx expo start --tunnel ngrok
```
