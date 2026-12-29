import hashlib
import json
import os
import sqlite3
import time
from pathlib import Path
import httpx
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
DB_PATH = Path(__file__).resolve().parent / "sangam_cache.db"
load_dotenv(dotenv_path=ENV_PATH, override=True)

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
SARVAM_BASE_URL = "https://api.sarvam.ai"
MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB

app = FastAPI(title="SANGAM API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _init_cache() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cache (
                k TEXT PRIMARY KEY,
                v TEXT NOT NULL,
                ts REAL NOT NULL
            )
            """
        )
        conn.commit()


def _cache_get(key: str, ttl: int = 86400 * 7):
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute("SELECT v, ts FROM cache WHERE k = ?", (key,)).fetchone()
    if not row or (time.time() - row[1]) > ttl:
        return None
    return json.loads(row[0])


def _cache_set(key: str, value: dict) -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO cache (k, v, ts) VALUES (?, ?, ?)",
            (key, json.dumps(value, ensure_ascii=False), time.time()),
        )
        conn.commit()


def _make_key(prefix: str, obj: dict) -> str:
    raw = json.dumps(obj, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(f"{prefix}:{raw}".encode("utf-8")).hexdigest()


_init_cache()


class TranslateIn(BaseModel):
    text: str
    source_language_code: str = "te-IN"
    target_language_code: str = "en-IN"


class TTSIn(BaseModel):
    text: str
    target_language_code: str = "en-IN"
    speaker: str = "priya"


class TriageIn(BaseModel):
    severity: str = "routine"  # routine | urgent | emergency
    body_area: str = "general"  # chest | head | stomach | breathing | general
    notes: str = ""


class ConverseIn(BaseModel):
    text: str
    source_language_code: str = "te-IN"
    target_language_code: str = "en-IN"
    speaker: str = "priya"
    include_audio: bool = True


def _require_key() -> str:
    if not SARVAM_API_KEY:
        raise HTTPException(status_code=500, detail="SARVAM_API_KEY is missing")
    return SARVAM_API_KEY


async def _sarvam_translate(text: str, src: str, tgt: str) -> dict:
    clean = text.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="text cannot be empty")
    if len(clean) > 1000:
        raise HTTPException(status_code=400, detail="text exceeds 1000 characters")

    key = _make_key("tr", {"t": clean, "s": src, "d": tgt})
    cached = _cache_get(key)
    if cached is not None:
        return {**cached, "source": "cache"}

    api_key = _require_key()
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            f"{SARVAM_BASE_URL}/translate",
            headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
            json={
                "input": clean,
                "source_language_code": src,
                "target_language_code": tgt,
                "model": "mayura:v1",
            },
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=resp.status_code, detail="Upstream translation failed")
    data = resp.json()
    _cache_set(key, data)
    return {**data, "source": "sarvam"}


async def _sarvam_tts(text: str, lang: str, speaker: str) -> dict:
    clean = text.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="text cannot be empty")
    if len(clean) > 1000:
        raise HTTPException(status_code=400, detail="text exceeds 1000 characters")

    key = _make_key("tts", {"t": clean, "l": lang, "sp": speaker})
    cached = _cache_get(key)
    if cached is not None:
        return {**cached, "source": "cache"}

    api_key = _require_key()
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            f"{SARVAM_BASE_URL}/text-to-speech",
            headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
            json={
                "inputs": [clean],
                "target_language_code": lang,
                "speaker": speaker,
                "model": "bulbul:v3",
            },
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=resp.status_code, detail="Upstream TTS failed")
    data = resp.json()
    _cache_set(key, data)
    return {**data, "source": "sarvam"}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "key_loaded": bool(SARVAM_API_KEY),
        "cache_file": DB_PATH.name,
    }


@app.post("/api/triage-phrase")
def triage_phrase(payload: TriageIn):
    sev_map = {"routine": "Routine", "urgent": "Urgent", "emergency": "Emergency"}
    area_map = {
        "chest": "chest pain",
        "head": "headache or dizziness",
        "stomach": "stomach discomfort",
        "breathing": "trouble breathing",
        "general": "general discomfort",
    }
    sev = sev_map.get(payload.severity.lower().strip(), "Routine")
    area = area_map.get(payload.body_area.lower().strip(), "discomfort")
    notes = " ".join(payload.notes.strip().split())[:200]
    phrase = f"[{sev}] Patient reports {area}."
    if notes:
        phrase = f"{phrase} Notes: {notes}"
    return {"phrase": phrase}


@app.post("/api/translate")
async def translate(payload: TranslateIn):
    return await _sarvam_translate(
        payload.text, payload.source_language_code, payload.target_language_code
    )


@app.post("/api/stt")
async def speech_to_text(file: UploadFile = File(...), language_code: str = Form("te-IN")):
    api_key = _require_key()
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio file exceeds 10 MB limit")

    raw_ct = (file.content_type or "audio/webm").split(";")[0].strip()
    filename = file.filename or ("audio.webm" if "webm" in raw_ct else "audio.wav")
    stt_model = os.getenv("SARVAM_STT_MODEL", "saaras:v3")

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            f"{SARVAM_BASE_URL}/speech-to-text",
            headers={"api-subscription-key": api_key},
            files={"file": (filename, audio_bytes, raw_ct)},
            data={"language_code": language_code, "model": stt_model},
        )
    if resp.status_code != 200:
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"Upstream STT failed ({stt_model}): {resp.text[:300]}",
        )
    return resp.json()


@app.post("/api/tts")
async def text_to_speech(payload: TTSIn):
    return await _sarvam_tts(payload.text, payload.target_language_code, payload.speaker)


@app.post("/api/converse")
async def converse(payload: ConverseIn):
    translated = await _sarvam_translate(
        payload.text, payload.source_language_code, payload.target_language_code
    )
    translated_text = (
        translated.get("translated_text")
        or translated.get("output")
        or payload.text
    )
    audio = None
    if payload.include_audio:
        audio = await _sarvam_tts(
            translated_text, payload.target_language_code, payload.speaker
        )
    return {
        "translated": translated,
        "audio": audio,
    }