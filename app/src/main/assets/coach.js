"use strict";
let cameraRun = null;
let poseLibrary;
function loadPoseLibrary() {
  if (!poseLibrary)
    poseLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "pose/pose.js";
      script.onload = resolve;
      script.onerror = () => {
        poseLibrary = null;
        reject(Error("The bundled camera model could not load."));
      };
      document.head.appendChild(script);
    });
  return poseLibrary;
}
function setFeedback(message) {
  const el = document.querySelector("#feedback");
  if (el && el.textContent !== Languages.translate(message)) el.textContent = message;
}
function stopCoach() {
  const run = cameraRun;
  cameraRun = null;
  if (run) {
    clearTimeout(run.timer);
    run.stream?.getTracks().forEach((track) => track.stop());
    const video = document.querySelector("#camera");
    if (video) video.srcObject = null;
    if (run.pose)
      Promise.resolve(run.pending)
        .catch(() => {})
        .then(() => run.pose.close())
        .catch(() => {});
  }
  const btn = document.querySelector("#startCamera");
  if (btn) btn.disabled = false;
  if (run) setFeedback("Camera stopped. Start again to calibrate.");
}
window.stopCoach = stopCoach;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopCoach();
});
async function startCoach() {
  if (cameraRun) return;
  const run = {
    coach: new V.Coach(),
    range: new RangePractice.Tracker(),
    timer: 0,
  };
  cameraRun = run;
  const button = document.querySelector("#startCamera"),
    video = document.querySelector("#camera");
  const current = () => cameraRun === run;
  button.disabled = true;
  setFeedback("Opening the front camera…");
  function fail(error) {
    if (!current()) return;
    stopCoach();
    setFeedback(
      error.name === "NotAllowedError"
        ? window.vyayamPlatform === "ios"
          ? "Camera access was declined. You can enable it in Settings → VYAYAM or use the written cues."
          : "Camera access was declined. You can enable it in Android app settings or use the written cues."
        : error.name === "NotFoundError"
          ? "No camera was found. Written form cues are available below."
          : "Live guidance is unavailable on this camera or WebView. Check camera access and WebView updates, then retry.",
    );
  }
  try {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("Camera unavailable");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "user" },
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
    });
    if (!current()) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    run.stream = stream;
    video.srcObject = stream;
    await video.play();
    if (!current()) return;
    setFeedback("Loading the on-device pose model…");
    await loadPoseLibrary();
    if (!current()) return;
    const pose = new Pose({
      locateFile: (file) => new URL("pose/" + file, document.baseURI).href,
    });
    run.pose = pose;
    pose.setOptions({
      modelComplexity: 0,
      smoothLandmarks: true,
      enableSegmentation: false,
      minDetectionConfidence: 0.65,
      minTrackingConfidence: 0.65,
    });
    pose.onResults((results) => {
      if (!current()) return;
      const angle = V.shoulderTilt(
        results.poseLandmarks,
        video.videoWidth,
        video.videoHeight,
        state.guide,
      );
      if (coachMode === "carry")
        setFeedback(run.coach.frame(angle, performance.now()));
      else {
        const def = RangePractice.modes[coachMode];
        const sample = RangePractice.measurement(
          results.poseLandmarks,
          video.videoWidth,
          video.videoHeight,
          state.guide,
          def[1],
          run.range.side,
        );
        setFeedback(
          run.range.frame(sample, performance.now(), targetFor(coachMode)),
        );
      }
    });
    async function next() {
      if (!current()) return;
      try {
        if (video.readyState >= 2) {
          run.pending = pose.send({ image: video });
          await run.pending;
        }
        if (current()) run.timer = setTimeout(next, 100);
      } catch (error) {
        fail(error);
      }
    }
    next();
  } catch (error) {
    fail(error);
  }
}
