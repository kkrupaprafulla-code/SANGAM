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
  statusEl.textContent = "Translating...";
  const tRes = await fetch(${API}/api/translate, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, source_language_code: src, target_language_code: dst }),
  });
  const tData = await tRes.json();
  const out = tData.translated_text || JSON.stringify(tData);
  statusEl.textContent = out;

  const sRes = await fetch(${API}/api/tts, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: out, target_language_code: dst }),
  });
  const sData = await sRes.json();
  if (sData.audios && sData.audios[0]) {
    player.src = data:audio/wav;base64,;
    player.play().catch(() => {});
  }
}

document.querySelectorAll(".aac button").forEach((btn) => {
  btn.addEventListener("click", () => {
    inputText.value = btn.dataset.msg;
    runFlow(btn.dataset.msg, "en-IN", staffLang.value);
  });
});

sendBtn.addEventListener("click", () => {
  if (inputText.value.trim()) runFlow(inputText.value.trim(), patientLang.value, staffLang.value);
});

micBtn.addEventListener("click", async () => {
  if (!recorder || recorder.state === "inactive") {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream);
    chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      const fd = new FormData();
      fd.append("file", new Blob(chunks, { type: "audio/webm" }), "speech.webm");
      fd.append("language_code", patientLang.value);
      statusEl.textContent = "Transcribing...";
      const res = await fetch(${API}/api/stt, { method: "POST", body: fd });
      const data = await res.json();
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
});
