# SANGAM

**An accessible communication bridge between patients and hospital staff.**

A patient who cannot speak, or does not share a language with the staff, still needs to say "I am in pain". SANGAM combines a one-tap phrase board, speech and text translation, voice playback and a sign-gesture helper in one web app.

Built with **FastAPI** and **Sarvam AI** for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon).

**[Live app](https://sangam-fawn.vercel.app/)** · **[Demo video](https://youtu.be/IdgcMaOuefo?si=BwY5rWiGgKKboWxU)** · **[Backend API](https://sangam-pjky.onrender.com)**

> **Note:** The backend runs on Render's free tier and sleeps when idle. The first request may be slow or return `502 Bad Gateway`. Wait a moment and retry.

## Features

- **AAC board:** one-tap clinical phrases for urgent and routine needs (AAC means Augmentative and Alternative Communication).
- **Voice and text input:** speak or type in English and supported Indian languages.
- **Translation and playback:** translate between patient and staff, then play the result aloud.
- **ISL / ASL gesture helper:** in-browser MediaPipe detection with pose locking, plus a fallback phrase to request a qualified interpreter.
- **Triage phrases and caching:** a `/api/triage-phrase` endpoint backed by SQLite caching.
- **Accessible themes:** colorblind-safe Okabe-Ito palette by default, with a High Contrast option.

## How It Works

```mermaid
flowchart LR
    U[Patient or staff] --> F[Web frontend]
    F -->|REST| B[FastAPI backend]
    B --> S[Sarvam AI]
    B --> C[(SQLite cache)]
    F --> G[MediaPipe in browser]
```

## Sarvam AI Stack

| Model | Endpoint | Purpose |
| --- | --- | --- |
| Saaras (`saaras:v3`, set by `SARVAM_STT_MODEL`) | `/api/stt` | Speech to text |
| Mayura (`mayura:v1`) | `/api/translate` | Translation |
| Bulbul (`bulbul:v3`, speaker `priya`) | `/api/tts` | Text to speech |

Other routes: `/health`, `/api/triage-phrase`, `/api/converse`.

## Getting Started (Windows PowerShell)

**You need:** Python 3, a [Sarvam API key](https://dashboard.sarvam.ai/), and a browser with microphone and camera access.

### 1. Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create `backend/.env`:

```env
SARVAM_API_KEY=your_sarvam_api_key_here
SARVAM_STT_MODEL=saaras:v3
```

Start the server:

```powershell
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Check that it is running:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

### 2. Frontend

In a second terminal, from the project root:

```powershell
python -m http.server 5500 --directory frontend
```

Open http://localhost:5500. When run locally, the app calls the backend at `http://127.0.0.1:8000`.

## Project Structure

```text
SANGAM/
├── backend/
│   ├── main.py            # FastAPI routes
│   ├── requirements.txt
│   └── .env               # API key (gitignored)
├── frontend/
│   ├── index.html         # AAC board, language selectors, controls, sign panel
│   ├── style.css          # Okabe-Ito and High Contrast themes
│   ├── app.js             # API calls, recording, gesture lock logic
│   └── isl-gesture.js     # Camera controller for pose detection
├── .gitignore
└── README.md
```

## Limitations

SANGAM is a hackathon prototype, not a medical device.

- The sign helper detects gestures and poses. It is not a full ISL or ASL translator.
- Machine translation and speech recognition can make mistakes. Confirm anything critical with a qualified interpreter or clinician.
- Do not enter real patient data into this demo.
