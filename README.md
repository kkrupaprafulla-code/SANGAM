# SANGAM

SANGAM is an accessible hospital communication web app that bridges patients and clinical staff. It combines a quick AAC (Augmentative and Alternative Communication) board, multilingual text input, speech-to-text, translation and voice playback.

Built with **FastAPI** and **Sarvam AI** for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon#leaderboard).

## Features

- Quick AAC board for common patient needs
- Speak or type a message
- Translation between patient and staff languages
- Voice playback of translated messages
- High-contrast, accessible layout

## Sarvam AI Stack

| Model | Endpoint | Purpose |
|---|---|---|
| Saaras (`saaras:v2.5`) | `/api/stt` | Speech-to-text |
| Mayura (`mayura:v1`) | `/api/translate` | Multilingual translation |
| Bulbul (`bulbul:v3`, speaker `priya`) | `/api/tts` | Text-to-speech |

## Project Structure

```text
SANGAM/
├── backend/
│   ├── main.py          # FastAPI routes: /health, /api/translate, /api/stt, /api/tts
│   ├── .env             # Local SARVAM_API_KEY (gitignored)
│   └── venv/            # Python virtual environment
├── frontend/
│   ├── index.html       # AAC board, language selectors, mic/text controls, audio player
│   ├── style.css        # High-contrast, accessible layout
│   └── app.js           # Client API calls and MediaRecorder flow
├── .gitignore
└── README.md
```

## Setup and Run Locally

The commands below are for Windows PowerShell.

### 1. Backend

From the project root, create and activate a virtual environment:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
```

Install the dependencies:

```powershell
pip install fastapi uvicorn httpx python-dotenv python-multipart
```

Create `backend/.env` with your API key from [Indus](https://indus.sarvam.ai/key-management?utm_source=devrel&utm_campaign=year-end-hackathon):

```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

Start the server:

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Verify it is running (in another terminal):

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8000/health"
```

### 2. Frontend

In a second terminal, from the project root:

```powershell
cd frontend
..\backend\venv\Scripts\python.exe -m http.server 5500
```

Open `http://127.0.0.1:5500/` in Chrome.

## Usage

1. Select the Patient and Staff languages.
2. Tap a Quick AAC Board button: `I need help`, `I am uncomfortable`, `Call the nurse`, `I need water` or `ISL Interpreter`.
3. Or type a message, or use **Record** (Saaras).
4. Click **Translate & Speak** (Mayura + Bulbul).

## Supported Languages (UI)

**Patient:** Hindi (`hi-IN`), Telugu (`te-IN`), English (`en-IN`), Tamil (`ta-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Bengali (`bn-IN`), Marathi (`mr-IN`), Gujarati (`gu-IN`), Punjabi (`pa-IN`)

**Staff:** English (`en-IN`), Telugu (`te-IN`), Hindi (`hi-IN`)

## Integration Notes and Troubleshooting

- **Bulbul migration:** `bulbul:v2` returned a deprecation error during testing, so `/api/tts` now uses `bulbul:v3`. The speaker was changed from `anushka` to `priya`, which is compatible with v3.
- **PowerShell quoting:** When writing `frontend/app.js` from PowerShell, use single-quoted here-strings (`@' ... '@`) so template literals and backticks are not altered.
- **Browser DevTools:** Use `Ctrl + Shift + J` or `Ctrl + Shift + I` if your laptop hotkeys intercept `F12`.
