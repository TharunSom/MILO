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
1. Install packages:
   ```powershell
   cd mobile
   npm install
   ```
2. **Backend Connection (Automatic — Even Across Different Networks / 5G!):**
   - **Mobile on 5G / different network, Laptop on Wi-Fi/LAN:** Start Expo with `--tunnel ngrok`. Expo's Metro server automatically proxies `/milo-api/*` to `http://127.0.0.1:8000` on your laptop over Expo's HTTPS tunnel — no `.env` edits, no firewall changes, and no second tunnel needed!
   - **Both on same Wi-Fi:** Leave `mobile/.env` unset and run `npx expo start --lan` — MILO auto-detects the laptop's IP cleanly.

---

## 2. Run Locally (3 Terminals)

### Terminal 1 — Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --reload-dir app
```
*(Or omit `--reload` if your project lives inside OneDrive; `--reload-dir app` stops `WatchFiles` from reloading on `.venv` package files.)*

### Terminal 2 — Caregiver Web Dashboard (`http://localhost:5173`)
```powershell
cd web
npm run dev
```

### Terminal 3 — Senior Mobile App (Scan QR in Expo Go)
If your **phone is on 5G / mobile data** and your **laptop is on Wi-Fi/LAN** (cross-network):
```powershell
cd mobile
npx expo start --tunnel ngrok
```
If your phone and laptop are on the **same Wi-Fi**:
```powershell
cd mobile
npx expo start --lan
```

---

## 3. Deploy 1 Public Link (Zero-Install Web App + API on Render)

The root [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) bundle **both** the Expo Web version of `mobile/` and the FastAPI `backend/` into **one HTTPS URL** so anyone can open MILO directly in a phone or laptop browser (with voice, microphone, English/Kannada, check-ins, memories, games, and SOS):

1. Open [Render](https://render.com) -> **New +** -> **Blueprint** (or **Web Service** -> Docker).
2. Connect GitHub repo `TharunSom/MILO` (Render reads `render.yaml` + `Dockerfile`).
3. Paste your 4 secret keys (`DATABASE_URL`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `ELEVENLABS_API_KEY`) in Render's Environment panel and click **Deploy**.
4. Share the generated HTTPS URL (e.g. `https://milo-companion.onrender.com`). Every visitor opens MILO straight in their browser with HTTPS microphone support and automatic same-origin backend connectivity.
