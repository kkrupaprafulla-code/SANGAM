const POSE_PHRASES = {
  shared: {
    THUMB_UP: "Yes, I understand.",
    OPEN_PALM: "Please wait, I need assistance.",
    POINT_HELP: "I need help right now.",
    VICTORY_CHECK: "I am feeling a bit better.",
    FIST_ALERT: "Emergency, please call a nurse.",
  },
  isl: {
    THUMB_UP: "Yes, I understand (ISL pose beta).",
    OPEN_PALM: "Please wait, I need assistance (ISL pose beta).",
    POINT_HELP: "I need help right now (ISL pose beta).",
    VICTORY_CHECK: "Two-part check needed (ISL pose beta).",
    FIST_ALERT: "Emergency, please call a nurse (ISL pose beta).",
  },
  asl: {
    THUMB_UP: "Yes / good (ASL pose beta).",
    OPEN_PALM: "Stop or please wait (ASL pose beta).",
    POINT_HELP: "I need help (ASL pose beta).",
    VICTORY_CHECK: "Checking in / okay (ASL pose beta).",
    FIST_ALERT: "Emergency alert (ASL pose beta).",
  },
};

export function classifyHandLandmarks(landmarks, standard = "shared") {
  if (!landmarks || landmarks.length < 21) return null;

  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8], indexPip = landmarks[6];
  const middleTip = landmarks[12], middlePip = landmarks[10];
  const ringTip = landmarks[16], ringPip = landmarks[14];
  const pinkyTip = landmarks[20], pinkyPip = landmarks[18];

  const extended = {
    index: indexTip.y < indexPip.y,
    middle: middleTip.y < middlePip.y,
    ring: ringTip.y < ringPip.y,
    pinky: pinkyTip.y < pinkyPip.y,
  };

  const extCount = Object.values(extended).filter(Boolean).length;
  const thumbUp =
    thumbTip.y < wrist.y - 0.12 &&
    !extended.index &&
    !extended.middle &&
    !extended.ring &&
    !extended.pinky;

  const dict = POSE_PHRASES[standard] || POSE_PHRASES.shared;

  if (thumbUp) return { gesture: "THUMB_UP", standard, phrase: dict.THUMB_UP };
  if (extCount >= 4) return { gesture: "OPEN_PALM", standard, phrase: dict.OPEN_PALM };
  if (extended.index && extended.middle && !extended.ring && !extended.pinky) {
    return { gesture: "VICTORY_CHECK", standard, phrase: dict.VICTORY_CHECK };
  }
  if (extended.index && !extended.middle && !extended.ring && !extended.pinky) {
    return { gesture: "POINT_HELP", standard, phrase: dict.POINT_HELP };
  }
  if (extCount === 0) return { gesture: "FIST_ALERT", standard, phrase: dict.FIST_ALERT };
  return null;
}

export async function createIslCameraController({ videoEl, getStandard, onResult, onStatus }) {
  let stream = null;
  let rafId = null;
  let handLandmarker = null;
  let lastVideoTime = -1;

  async function initModel() {
    if (handLandmarker) return handLandmarker;
    onStatus("Loading MediaPipe hand tracker...");
    const vision = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs"
    );
    const fileset = await vision.FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    handLandmarker = await vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: 1,
    });
    return handLandmarker;
  }

  function loop() {
    if (!stream || !handLandmarker) return;
    if (videoEl.readyState >= 2 && videoEl.currentTime !== lastVideoTime) {
      lastVideoTime = videoEl.currentTime;
      const res = handLandmarker.detectForVideo(videoEl, performance.now());
      const landmarks = res.landmarks && res.landmarks[0];
      const standard = typeof getStandard === "function" ? getStandard() : "shared";
      onResult(classifyHandLandmarks(landmarks, standard));
    }
    rafId = requestAnimationFrame(loop);
  }

  return {
    async start() {
      await initModel();
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      videoEl.srcObject = stream;
      await videoEl.play();
      onStatus("Camera active — hold a pose");
      loop();
    },
    stop() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      videoEl.srcObject = null;
      onStatus("Camera off");
    },
    isRunning() {
      return Boolean(stream);
    },
  };
}