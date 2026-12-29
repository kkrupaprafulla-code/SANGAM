import { createIslCameraController } from "./isl-gesture.js";

const RENDER_API = "https://sangam-pjky.onrender.com";
const LOCAL_API = "http://127.0.0.1:8000";
const API =
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "localhost"
    ? LOCAL_API
    : RENDER_API;

const THEME_STORAGE_KEY = "sangam_theme";
const ISL_FALLBACK_PHRASE =
  "Please request a qualified Indian Sign Language interpreter";

const inputText = document.getElementById("inputText");
const statusEl = document.getElementById("status");
const player = document.getElementById("player");
const patientLang = document.getElementById("patientLang");
const staffLang = document.getElementById("staffLang");
const micBtn = document.getElementById("micBtn");
const sendBtn = document.getElementById("sendBtn");
const themeToggleBtn = document.getElementById("themeToggleBtn");

const islBtn = document.getElementById("islBtn");
const islPanel = document.getElementById("islPanel");
const closeIslBtn = document.getElementById("closeIslBtn");
const signStandard = document.getElementById("signStandard");
const islVideo = document.getElementById("islVideo");
const islDetected = document.getElementById("islDetected");
const toggleCamBtn = document.getElementById("toggleCamBtn");
const useGestureBtn = document.getElementById("useGestureBtn");
const requestHumanIslBtn = document.getElementById("requestHumanIslBtn");

let recorder, chunks = [];
let latestGesture = null;
let lastGestureName = null;
let gestureStreak = 0;
let islCam = null;

function applyTheme(theme) {
  const isHighContrast = theme === "hc";
  if (isHighContrast) {
    document.documentElement.setAttribute("data-theme", "hc");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  if (themeToggleBtn) {
    themeToggleBtn.textContent = isHighContrast
      ? "Theme: High Contrast"
      : "Theme: Okabe-Ito";
    themeToggleBtn.setAttribute("aria-pressed", String(isHighContrast));
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isHighContrast ? "hc" : "okabe-ito");
  } catch (_) {}
}

(() => {
  let saved = "okabe-ito";
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY) || "okabe-ito";
  } catch (_) {}
  applyTheme(saved);
})();

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const next =
      document.documentElement.getAttribute("data-theme") === "hc"
        ? "okabe-ito"
        : "hc";
    applyTheme(next);
  });
}

function setStatus(msg, ok = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle("ok", ok);
}

function pickRecordingMimeType() {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

async function runFlow(text, src, dst, { skipTranslate = false } = {}) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) {
    setStatus("Enter or select a message first.");
    return;
  }

  const isEnglishFallback =
    clean.toLowerCase() === ISL_FALLBACK_PHRASE.toLowerCase() &&
    dst.toLowerCase().startsWith("en");
  const shouldTranslate = !skipTranslate && !isEnglishFallback && src !== dst;

  try {
    let out = clean;

    if (shouldTranslate) {
      setStatus(`Translating (${src} -> ${dst})...`);
      const tRes = await fetch(`${API}/api/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: clean,
          source_language_code: src,
          target_language_code: dst,
        }),
      });
      const tText = await tRes.text();
      if (!tRes.ok) throw new Error(`Translate ${tRes.status}: ${tText}`);
      const tData = JSON.parse(tText);
      out = tData.translated_text || clean;
    }

    setStatus(`Translated: ${out} (generating audio...)`);
    const sRes = await fetch(`${API}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: out,
        target_language_code: dst,
        speaker: "priya",
      }),
    });
    const sText = await sRes.text();
    if (!sRes.ok) throw new Error(`TTS ${sRes.status}: ${sText}`);
    const sData = JSON.parse(sText);

    const b64 = sData.audios && sData.audios[0];
    if (b64) {
      player.src = `data:audio/wav;base64,${b64}`;
      await player.play().catch(() => {});
      setStatus(out, true);
    } else {
      setStatus(`${out} (no audio returned)`, true);
    }
  } catch (err) {
    setStatus(`Error: ${err.message}`);
    console.error(err);
  }
}

document.querySelectorAll(".aac button[data-msg]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const msg = (btn.dataset.msg || "").trim();
    if (!msg) return;
    inputText.value = msg;
    runFlow(msg, "en-IN", staffLang.value);
  });
});

sendBtn.addEventListener("click", () => {
  const val = inputText.value.trim();
  if (val) runFlow(val, patientLang.value, staffLang.value);
});

micBtn.addEventListener("click", async () => {
  try {
    if (!recorder || recorder.state === "inactive") {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickRecordingMimeType();
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        (async () => {
          try {
            const actualMime = recorder.mimeType || mimeType || "audio/webm";
            const ext = actualMime.includes("mp4")
              ? "mp4"
              : actualMime.includes("ogg")
              ? "ogg"
              : "webm";
            const blob = new Blob(chunks, { type: actualMime });
            if (blob.size < 512) {
              setStatus("Recording too short — hold Record for 2–3 seconds.");
              return;
            }
            const fd = new FormData();
            fd.append("file", blob, `speech.${ext}`);
            fd.append("language_code", patientLang.value);
            setStatus("Transcribing with Saaras...");
            const res = await fetch(`${API}/api/stt`, { method: "POST", body: fd });
            const raw = await res.text();
            if (!res.ok) throw new Error(`STT ${res.status}: ${raw}`);
            const data = JSON.parse(raw);
            const transcript = (data.transcript || "").trim();
            inputText.value = transcript;
            if (transcript) {
              await runFlow(transcript, patientLang.value, staffLang.value);
            } else {
              setStatus("No speech detected in recording.");
            }
          } catch (err) {
            setStatus(`STT error: ${err.message}`);
            console.error(err);
          }
        })();
      };
      recorder.start();
      micBtn.textContent = "Stop Recording";
      micBtn.setAttribute("aria-pressed", "true");
      setStatus("Recording... speak clearly, then click Stop Recording.");
    } else {
      recorder.stop();
      micBtn.textContent = "Record (Saaras)";
      micBtn.setAttribute("aria-pressed", "false");
    }
  } catch (err) {
    setStatus(`Mic error: ${err.message}`);
    console.error(err);
  }
});

islBtn.addEventListener("click", () => {
  islPanel.hidden = false;
});

closeIslBtn.addEventListener("click", () => {
  if (islCam && islCam.isRunning()) {
    islCam.stop();
    toggleCamBtn.textContent = "Start Camera";
    useGestureBtn.disabled = true;
  }
  gestureStreak = 0;
  lastGestureName = null;
  islPanel.hidden = true;
});

toggleCamBtn.addEventListener("click", async () => {
  try {
    if (!islCam) {
      islCam = await createIslCameraController({
        videoEl: islVideo,
        getStandard: () => signStandard.value,
        onStatus: (msg) => {
          islDetected.textContent = msg;
        },
        onResult: (match) => {
          if (!match) {
            gestureStreak = 0;
            lastGestureName = null;
            latestGesture = null;
            useGestureBtn.disabled = true;
            if (islCam && islCam.isRunning()) {
              islDetected.textContent = "No known pose";
            }
            return;
          }

          if (match.gesture === lastGestureName) {
            gestureStreak += 1;
          } else {
            lastGestureName = match.gesture;
            gestureStreak = 1;
          }

          latestGesture = match;
          const locked = gestureStreak >= 8;
          islDetected.textContent = locked
            ? `Locked: ${match.gesture} — "${match.phrase}"`
            : `Detecting ${match.gesture}...`;
          useGestureBtn.disabled = !locked;
        },
      });
    }

    if (!islCam.isRunning()) {
      await islCam.start();
      toggleCamBtn.textContent = "Stop Camera";
    } else {
      islCam.stop();
      toggleCamBtn.textContent = "Start Camera";
      useGestureBtn.disabled = true;
    }
  } catch (err) {
    islDetected.textContent = `Camera error: ${err.message}`;
    console.error(err);
  }
});

useGestureBtn.addEventListener("click", () => {
  if (!latestGesture) return;
  inputText.value = latestGesture.phrase;
  runFlow(latestGesture.phrase, "en-IN", staffLang.value);
});

requestHumanIslBtn.addEventListener("click", () => {
  inputText.value = ISL_FALLBACK_PHRASE;
  runFlow(ISL_FALLBACK_PHRASE, "en-IN", staffLang.value, {
    skipTranslate: staffLang.value.startsWith("en"),
  });
});