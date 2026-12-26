const API = "http://127.0.0.1:8000";
const inputText = document.getElementById("inputText");
const statusEl = document.getElementById("status");
const player = document.getElementById("player");
const patientLang = document.getElementById("patientLang");
const staffLang = document.getElementById("staffLang");
const micBtn = document.getElementById("micBtn");
const sendBtn = document.getElementById("sendBtn");

let recorder, chunks = [];

async function runFlow(text, src, dst) {
  statusEl.textContent = "Translating (" + src + " -> " + dst + ")...";
  try {
    const tRes = await fetch(API + "/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text,
        source_language_code: src,
        target_language_code: dst,
      }),
    });
    const tText = await tRes.text();
    if (!tRes.ok) throw new Error("Translate " + tRes.status + ": " + tText);
    const tData = JSON.parse(tText);
    const out = tData.translated_text || tText;
    statusEl.textContent = "Translated: " + out + " (generating audio...)";

    const sRes = await fetch(API + "/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: out,
        target_language_code: dst,
        speaker: "priya",
      }),
    });
    const sText = await sRes.text();
    if (!sRes.ok) throw new Error("TTS " + sRes.status + ": " + sText);
    const sData = JSON.parse(sText);

    const b64 = sData.audios && sData.audios[0];
    if (b64) {
      player.src = "data:audio/wav;base64," + b64;
      await player.play().catch(function () {});
      statusEl.textContent = out;
    } else {
      statusEl.textContent = out + " (no audio returned)";
    }
  } catch (err) {
    statusEl.textContent = "Error: " + err.message;
    console.error(err);
  }
}

document.querySelectorAll(".aac button").forEach(function (btn) {
  btn.addEventListener("click", function () {
    inputText.value = btn.dataset.msg;
    runFlow(btn.dataset.msg, "en-IN", staffLang.value);
  });
});

sendBtn.addEventListener("click", function () {
  const val = inputText.value.trim();
  if (val) runFlow(val, patientLang.value, staffLang.value);
});

micBtn.addEventListener("click", async function () {
  try {
    if (!recorder || recorder.state === "inactive") {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorder = new MediaRecorder(stream);
      chunks = [];
      recorder.ondataavailable = function (e) { chunks.push(e.data); };
      recorder.onstop = async function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        const fd = new FormData();
        fd.append("file", new Blob(chunks, { type: "audio/webm" }), "speech.webm");
        fd.append("language_code", patientLang.value);
        statusEl.textContent = "Transcribing with Saaras...";
        const res = await fetch(API + "/api/stt", { method: "POST", body: fd });
        const raw = await res.text();
        if (!res.ok) throw new Error("STT " + res.status + ": " + raw);
        const data = JSON.parse(raw);
        inputText.value = data.transcript || "";
        if (data.transcript) runFlow(data.transcript, patientLang.value, staffLang.value);
      };
      recorder.start();
      micBtn.textContent = "Stop Recording";
      micBtn.setAttribute("aria-pressed", "true");
    } else {
      recorder.stop();
      micBtn.textContent = "Record (Saaras)";
      micBtn.setAttribute("aria-pressed", "false");
    }
  } catch (err) {
    statusEl.textContent = "Mic error: " + err.message;
    console.error(err);
  }
});
