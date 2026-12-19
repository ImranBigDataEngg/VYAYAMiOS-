"use strict";

const MovementGuides = (() => {
  // Times use the source clip clock. Cues stay synchronized at every playback speed.
  const phases = {
    goblet: [
      [0, "Set up", "Cup the bell at chest height. Plant both feet."],
      [0.8, "Lower", "Bend your hips and knees together. Keep the bell close."],
      [3.25, "Stand", "Press through your feet and stand tall."],
    ],
    deadlift: [
      [
        0,
        "Set up",
        "Start with the handle between your feet. Hinge back and take it with both hands.",
      ],
      [
        0.8,
        "Stand",
        "Push the floor away. Let the bell travel close to your legs.",
      ],
      [
        3.25,
        "Lower",
        "Send your hips back and return the bell to the floor with control.",
      ],
    ],
    row: [
      [
        0,
        "Brace",
        "Support your free hand on a stable bench. Let the bell hang under the working shoulder.",
      ],
      [
        0.8,
        "Pull",
        "Draw your elbow toward your hip while keeping your torso steady.",
      ],
      [
        3.25,
        "Lower",
        "Extend the arm with control. Repeat with the other arm.",
      ],
    ],
    press: [
      [
        0,
        "Set up",
        "Lie on your back with knees bent. Keep the working wrist above the elbow.",
      ],
      [0.8, "Press", "Press the bell upward with a steady wrist."],
      [
        3.25,
        "Lower",
        "Bend the elbow until your upper arm gently meets the floor. Switch arms after the set.",
      ],
    ],
    lunge: [
      [
        0,
        "Set up",
        "Hold the bell at your chest and stand with feet hip-width apart.",
      ],
      [
        0.8,
        "Step back",
        "Step one foot behind you, then bend both knees with control.",
      ],
      [
        3.25,
        "Return",
        "Drive through the front foot to rise. Bring the rear foot forward and switch sides.",
      ],
    ],
    carry: [
      [0, "Stand tall", "Hold the bell at one side. Keep your torso upright."],
      [
        0.7,
        "First step",
        "Lift one foot, then place it down softly. Keep the bell steady.",
      ],
      [
        3.2,
        "Other foot",
        "March with the other foot. Change hands for the next set.",
      ],
    ],
    squat: [
      [
        0,
        "Set up",
        "Stand with feet comfortably apart and your weight across each whole foot.",
      ],
      [
        0.8,
        "Lower",
        "Bend your hips and knees. Let your arms move forward for balance.",
      ],
      [
        3.25,
        "Stand",
        "Stand through both feet and return your arms to your sides.",
      ],
    ],
    pushup: [
      [
        0,
        "Set up",
        "Place your hands under your shoulders. Form a long line from head to heels.",
      ],
      [0.8, "Lower", "Bend the elbows and lower your chest and hips together."],
      [3.25, "Press", "Push the floor away. Return to your starting plank."],
    ],
  };

  // The goal films follow the same six-second clock. Keep the full localized
  // setup cue available during each chapter, including mirrored playback.
  const goalChapters = {
    dbcurl: ["Lift", "Lower"],
    dbpress: ["Lift", "Lower"],
    bbcurl: ["Lift", "Lower"],
    bblift: ["Lift", "Lower"],
    bandcurl: ["Lift", "Lower"],
    bandpress: ["Lift", "Lower"],
    halo: ["Lift", "Return"], swing: ["Stand", "Return"],
    goodmorning: ["Lower", "Stand"], overheadpress: ["Press", "Lower"],
    deadbug: ["Extend", "Return"], plank: ["Brace", "Return"],
    sideplank: ["Lift", "Lower"], pike: ["Lower", "Press"],
    wallslide: ["Lift", "Lower"], calfraise: ["Lift", "Lower"],
    curl: ["Lift", "Lower"], selfcurl: ["Lift", "Lower"],
    curlhold: ["Hold", "Return"], wristext: ["Lift", "Lower"],
    wristflex: ["Lift", "Lower"],
  };
  const yogaCues = {
    mountain: ["Spread your weight evenly across both feet and allow the shoulders to settle.", "Soften your legs and relax your arms."],
    chair: ["Keep the knees tracking with the toes and reach only as high as your shoulders allow.", "Press through both feet to stand tall."],
    fold: ["Let the neck soften and keep enough bend in the knees to breathe comfortably.", "Bend your knees slightly and rise slowly."],
    tree: ["Use a wall for support. Keep the lifted foot off the knee joint.", "Lower the lifted foot with control and repeat on the other side."],
    easyseat: ["Support the hips on a folded towel if your knees sit high.", "Uncross the legs slowly and change the crossing for another hold."],
    staff: ["Reach the heels forward and keep a small bend in the knees if needed.", "Ease the thighs and bend one knee at a time."],
    butterfly: ["Let the knees settle under their own weight. Keep the chest comfortably lifted.", "Support your thighs with your hands as you bring your knees together."],
    child: ["Rest your forehead on a support if needed and keep breathing freely.", "Press gently through your hands and return to hands and knees."],
    catcow: ["Move slowly with each breath. Let the head follow the spine.", "Return to a comfortable neutral spine."],
    sphinx: ["Keep the collarbones wide and ease the lift if the lower back feels compressed.", "Lower your chest and rest your head comfortably."],
    bridge: ["Keep both knees pointing forward and avoid turning your head.", "Lower the hips slowly while keeping the feet planted."],
    rest: ["Let the jaw loosen and let both hands rest open.", "Deepen the breath, bend the knees and roll to one side before sitting up."],
  };
  for (const movement of V.catalog) {
    if (yogaCues[movement.id]) {
      const [hold, release] = yogaCues[movement.id];
      phases[movement.id] = [[0,"Set up",movement.cue],[0.8,"Hold",hold],[3.25,"Return",release]];
    }
    const chapters = goalChapters[movement.id];
    if (chapters) phases[movement.id] = [
      [0, "Set up", movement.cue],
      [movement.id === "curlhold" ? 1.3 : 0.8, chapters[0], movement.cue],
      [movement.id === "curlhold" ? 4.6 : 3.25, chapters[1], movement.cue],
    ];
  }
  const modal = document.getElementById("movementDialog");
  const video = modal.querySelector("video");
  const slider = modal.querySelector("#filmSeek");
  const play = modal.querySelector("#filmPlay");
  const loop = modal.querySelector("#filmLoop");
  const mirror = modal.querySelector("#filmMirror");
  const chapters = modal.querySelector("#filmChapters");
  const cue = modal.querySelector("#filmCue");
  const status = modal.querySelector("#filmStatus");
  const speeds = modal.querySelector("#filmRate");
  let current, controller, objectURL, activeChapter, opener;
  let rate = 0.5;

  function has(id) {
    return Object.prototype.hasOwnProperty.call(phases, id);
  }
  function button(id, label = "Watch guide") {
    if (!has(id)) return "";
    return (
      '<button type="button" data-guide="' +
      id +
      '" class="film-link"><span aria-hidden="true">▷</span> ' + label + '</button>'
    );
  }
  function clock(time) {
    const seconds = Math.floor(time || 0);
    return (
      Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
    );
  }
  function updateTime() {
    if (!current) return;
    const time = video.currentTime || 0;
    slider.value = time;
    modal.querySelector("#filmTime").textContent =
      clock(time) + " / " + clock(video.duration);
    const steps = phases[current.id];
    let index = 0;
    for (let i = 1; i < steps.length; i++)
      if (time + 0.001 >= steps[i][0]) index = i;
    if (index === activeChapter) return;
    activeChapter = index;
    cue.textContent = steps[index][2];
    [...chapters.children].forEach((el, i) =>
      el.setAttribute("aria-current", String(index === i)),
    );
  }
  function reflectPlay() {
    const label = video.ended ? "Replay" : video.paused ? "Play" : "Pause";
    play.textContent = label;
    play.setAttribute("aria-label", label + " guide");
  }
  function seek(seconds) {
    if (Number.isFinite(video.duration))
      video.currentTime = Math.max(0, Math.min(video.duration, seconds));
    updateTime();
  }
  function ready(enabled) {
    for (const el of modal.querySelectorAll(
      "[data-transport], #filmSeek, #filmChapters button",
    ))
      el.disabled = !enabled;
  }
  function failure() {
    if (!current) return;
    ready(false);
    status.textContent =
      "Video could not be played. Close and reopen the guide to retry.";
    cue.textContent = current.cue;
  }
  function pause() {
    video.pause();
  }
  function close() {
    if (modal.open) modal.close();
  }

  async function open(id, trigger) {
    const move = V.catalog.find((m) => m.id === id);
    if (!move || !has(id) || modal.open) return;
    if (page === "yoga") Yoga.pause();
    stopCoach();
    current = move;
    modal.querySelector("#filmAnatomy").innerHTML = Anatomy.panel(move, true);
    opener = trigger;
    activeChapter = -1;
    modal.querySelector("#filmTitle").textContent = move.name;
    modal.querySelector("#filmType").textContent =
      move.pattern + " · " + (move.stance || (move.each ? "Per side" : "Both sides"));
    chapters.replaceChildren();
    for (const [time, label] of phases[id]) {
      const el = document.createElement("button");
      el.type = "button";
      el.textContent = label;
      el.dataset.time = time;
      chapters.append(el);
    }
    video.style.transform = "";
    video.loop = loop.getAttribute("aria-pressed") === "true";
    mirror.hidden = !move.each;
    mirror.setAttribute("aria-pressed", "false");
    speeds.value = String(rate);
    slider.value = 0;
    updateTime();
    reflectPlay();
    ready(false);
    status.textContent = "Loading guide…";
    modal.showModal();
    const request = new AbortController();
    controller = request;
    try {
      // The short local clip becomes seekable even on WebViews that serve assets without HTTP ranges.
      // VP8 WebM where supported (Android); the identical H.264 clip elsewhere (iPhone, iPad).
      const webm = video.canPlayType('video/webm; codecs="vp8"') !== "";
      const response = await fetch(webm ? "guides/" + id + ".webm" : "tv/" + id + ".mp4", {
        signal: request.signal,
      });
      if (!response.ok) throw Error("Missing clip");
      const blob = await response.blob();
      if (request.signal.aborted) return;
      objectURL = URL.createObjectURL(blob);
      video.src = objectURL;
      video.load();
    } catch (error) {
      if (!request.signal.aborted) failure();
    }
  }

  modal.addEventListener("close", () => {
    controller?.abort();
    controller = null;
    current = null;
    pause();
    video.removeAttribute("src");
    video.load();
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
  video.addEventListener("loadeddata", () => {
    if (!current || !video.src || !Number.isFinite(video.duration)) return;
    slider.max = video.duration;
    video.playbackRate = rate;
    status.textContent = "";
    ready(true);
    updateTime();
    reflectPlay();
  });
  video.addEventListener("error", failure);
  for (const event of ["play", "pause", "ended"])
    video.addEventListener(event, reflectPlay);
  for (const event of ["timeupdate", "seeked"])
    video.addEventListener(event, updateTime);
  play.addEventListener("click", async () => {
    if (!video.paused) {
      pause();
      return;
    }
    if (video.ended) seek(0);
    try {
      await video.play();
    } catch (error) {
      if (error.name !== "AbortError") failure();
    }
  });
  modal.querySelector("#filmBack").onclick = () => seek(video.currentTime - 1);
  modal.querySelector("#filmForward").onclick = () =>
    seek(video.currentTime + 1);
  slider.oninput = () => seek(Number(slider.value));
  chapters.addEventListener("click", (event) => {
    const el = event.target.closest("button[data-time]");
    if (el) seek(Number(el.dataset.time));
  });
  speeds.onchange = () => {
    rate = Number(speeds.value);
    video.playbackRate = rate;
  };
  loop.onclick = () => {
    video.loop = !video.loop;
    loop.setAttribute("aria-pressed", String(video.loop));
  };
  mirror.onclick = () => {
    const enabled = mirror.getAttribute("aria-pressed") !== "true";
    mirror.setAttribute("aria-pressed", String(enabled));
    video.style.transform = enabled ? "scaleX(-1)" : "";
  };
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("button[data-guide]");
    if (trigger) open(trigger.dataset.guide, trigger);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  return { button, has, close, pause, isOpen: () => modal.open };
})();
window.pauseMovementGuide = MovementGuides.pause;
