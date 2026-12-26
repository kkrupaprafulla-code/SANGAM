import os
from pathlib import Path
import httpx
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
SARVAM_BASE_URL = "https://api.sarvam.ai"

app = FastAPI(title="SANGAM API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class TranslateIn(BaseModel):
    text: str
    source_language_code: str = "te-IN"
    target_language_code: str = "en-IN"


class TTSIn(BaseModel):
    text: str
    target_language_code: str = "en-IN"
    speaker: str = "priya"


@app.get("/health")
def health():
    return {"status": "ok", "key_loaded": bool(SARVAM_API_KEY), "env_path": str(ENV_PATH)}


@app.post("/api/translate")
async def translate(payload: TranslateIn):
    if not SARVAM_API_KEY:
        raise HTTPException(status_code=500, detail="SARVAM_API_KEY is missing")
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            f"{SARVAM_BASE_URL}/translate",
            headers={"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"},
            json={
                "input": payload.text,
                "source_language_code": payload.source_language_code,
                "target_language_code": payload.target_language_code,
                "model": "mayura:v1",
            },
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)
    return resp.json()


@app.post("/api/stt")
async def speech_to_text(file: UploadFile = File(...), language_code: str = Form("te-IN")):
    if not SARVAM_API_KEY:
        raise HTTPException(status_code=500, detail="SARVAM_API_KEY is missing")
    audio_bytes = await file.read()
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            f"{SARVAM_BASE_URL}/speech-to-text",
            headers={"api-subscription-key": SARVAM_API_KEY},
            files={"file": (file.filename or "audio.wav", audio_bytes, file.content_type or "audio/wav")},
            data={"language_code": language_code, "model": "saaras:v2.5"},
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)
    return resp.json()


@app.post("/api/tts")
async def text_to_speech(payload: TTSIn):
    if not SARVAM_API_KEY:
        raise HTTPException(status_code=500, detail="SARVAM_API_KEY is missing")
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            f"{SARVAM_BASE_URL}/text-to-speech",
            headers={"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"},
            json={
                "inputs": [payload.text],
                "target_language_code": payload.target_language_code,
                "speaker": payload.speaker,
                "model": "bulbul:v3",
            },
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)
    return resp.json()


