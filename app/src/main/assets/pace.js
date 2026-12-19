"use strict";
(() => {
  const el = (id) => document.getElementById(id);
  const dialog = el("paceDialog"),
    toggle = el("paceToggle"),
    clock = el("paceClock");
  const music = el("paceMusic"),
    seconds = el("paceSeconds"),
    breaks = el("paceBreak");
  let exercise,
    rows,
    row,
    rep,
    resting,
    remaining,
    deadline,
    ticker,
    audio,
    nextBeat,
    beat;

  const video = el("paceVideo");
  let guide = "", lastTv = "";
  function publish() {
    if (!window.tvConnected) return;
    const payload = new URLSearchParams({guide, label: el("pacePhase").innerText,
      clock: clock.innerText, playing: String(Boolean(ticker && !resting)), rate: String(video.playbackRate)});
    if (payload.toString() === lastTv) return;
    lastTv = payload.toString();
    fetch("/tv-state?" + payload).catch(() => {});
  }
  window.refreshTv = () => { lastTv = ""; publish(); };
  function playGuide() {
    if (!guide || resting) return;
    video.play().catch(() => {});
  }
  function duration() {
    return resting
      ? 10000
      : 1000 *
          (exercise.unit === "sec" ? rows[row].amount : Number(seconds.value));
  }
  function display() {
    const current = rows[row];
    const phase = el("pacePhase");
    phase.replaceChildren();
    const parts = [
      ["Set", current.set],
      [current.side, ""],
      resting
        ? ["Rest", ""]
        : exercise.unit === "sec"
          ? ["Hold", ""]
          : ["Rep", rep + " / " + current.amount],
    ];
    for (const [label, value] of parts.filter(([label]) => label)) {
      if (phase.childNodes.length) phase.append(" · ");
      const span = document.createElement("span");
      span.textContent = label;
      phase.append(span, " " + value);
    }
  }
  function sound(now) {
    if (!music.checked || !audio || audio.state !== "running" || now < nextBeat)
      return;
    nextBeat = now + 500;
    const tone = audio.createOscillator(),
      gain = audio.createGain();
    tone.frequency.value =
      [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23][beat++ % 8] *
      (resting ? 0.5 : 1);
    const t = audio.currentTime;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    tone.connect(gain).connect(audio.destination);
    tone.start(t);
    tone.stop(t + 0.29);
  }
  function pause() {
    if (!ticker) return;
    remaining = Math.max(0, deadline - performance.now());
    clearInterval(ticker);
    ticker = null;
    video.pause(); publish();
    toggle.textContent = "Resume timer";
  }
  window.pausePace = pause;
  function advance() {
    const lastRep = exercise.unit === "sec" || rep >= rows[row].amount;
    if (!resting && lastRep && row === rows.length - 1) return false;
    if (!resting && (lastRep || breaks.value === "rep")) resting = true;
    else {
      resting = false;
      if (lastRep) {
        row++;
        rep = 1;
      } else rep++;
    }
    display();
    if (resting) video.pause(); else playGuide();
    return true;
  }
  function tick() {
    const now = performance.now();
    while (now >= deadline) {
      if (!advance()) {
        pause();
        clock.textContent = "0";
        el("pacePhase").textContent = "Timer complete";
        toggle.disabled = true; publish();
        return;
      }
      deadline += duration();
    }
    clock.textContent = Math.ceil((deadline - now) / 1000);
    publish(); sound(now);
  }
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-pace], [data-start-exercise]");
    if (!button) return;
    const data = button.dataset, auto = "startExercise" in data;
    const index = data.sessionIndex ?? data.pace;
    if (index !== undefined) {
      exercise = state.active?.exercises[Number(index)];
      if (!exercise) return;
      rows = exercise.rows.filter(r => !r.done);
    } else {
      exercise = {id: data.startExercise, name: data.name, unit: data.unit};
      rows = Array.from({length: Number(data.sets)}, (_, i) =>
        (data.each === "true" ? ["L", "R"] : [""]).map(side => ({set: i+1, side, amount: Number(data.reps)}))).flat();
    }
    if (!rows.length) {
      toast("All sets logged");
      return;
    }
    row = 0;
    rep = 1;
    resting = false;
    remaining = null;
    beat = 0;
    nextBeat = 0;
    seconds.disabled = breaks.disabled = toggle.disabled = false;
    el("paceLength").hidden = exercise.unit === "sec";
    toggle.textContent = "Start timer";
    el("paceTitle").textContent = exercise.name;
    if (!V.catalog.some((m) => m.id === exercise.id))
      el("paceTitle").setAttribute("translate", "no");
    else el("paceTitle").removeAttribute("translate");
    display();
    clock.textContent = Math.ceil(duration() / 1000);
    guide = auto && MovementGuides.has(data.startExercise) ? data.startExercise : "";
    video.hidden = !guide;
    el("paceVideoStatus").hidden = !auto || Boolean(guide);
    if (guide) video.src = "tv/" + guide + ".mp4";
    dialog.showModal();
    if (auto) toggle.click();
  });
  video.addEventListener("error", () => { if (guide && dialog.open) el("paceVideoStatus").hidden = false; });
  seconds.oninput = () => {
    if (seconds.validity.valid && seconds.value)
      clock.textContent = seconds.value;
  };
  toggle.onclick = () => {
    if (ticker) {
      pause();
      return;
    }
    if (
      exercise.unit !== "sec" &&
      (!seconds.value || !seconds.reportValidity())
    )
      return;
    seconds.disabled = breaks.disabled = true;
    if (window.AudioContext) {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    }
    video.playbackRate = exercise.unit === "sec" ? 1 : Math.min(4, Math.max(0.25, 6 / Number(seconds.value)));
    playGuide();
    deadline = performance.now() + (remaining ?? duration());
    toggle.textContent = "Pause";
    ticker = setInterval(tick, 100);
    tick();
  };
  el("paceClose").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    pause();
    guide = ""; video.pause(); video.removeAttribute("src"); video.load();
    el("pacePhase").textContent = ""; clock.textContent = ""; publish();
    if (audio) {
      audio.close();
      audio = null;
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
})();
