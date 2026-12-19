"use strict";
const RangePractice = (() => {
  // The angle is measured at the middle landmark in each triple.
  const joints = {
    knee: [
      [23, 25, 27],
      [24, 26, 28],
    ],
    hip: [
      [11, 23, 25],
      [12, 24, 26],
    ],
    elbow: [
      [11, 13, 15],
      [12, 14, 16],
    ],
  };
  const modes = {
    goblet: [
      "Goblet squat",
      "knee",
      "Stand side-on with knees comfortably straight.",
    ],
    squat: [
      "Bodyweight squat",
      "knee",
      "Stand side-on with knees comfortably straight.",
    ],
    deadlift: [
      "Kettlebell deadlift",
      "hip",
      "Stand tall, side-on, with your shoulder, hip and knee visible.",
    ],
    row: [
      "Supported one-arm row",
      "elbow",
      "Face sideways with the working arm nearest the camera. Begin with your arm extended.",
    ],
    press: [
      "Single-arm floor press",
      "elbow",
      "Set the camera to your side at floor level. Start with your working arm extended.",
    ],
    pushup: [
      "Push-up",
      "elbow",
      "Set the camera to your side near the floor. Start at the top with your arms extended.",
    ],
  };
  function measurement(points, w, h, guide, joint, side = null) {
    if (!points || !w || !h || !joints[joint]) return null;
    const pad = (1 - guide / 100) / 2;
    const candidates = joints[joint]
      .map((ids, s) => {
        if (side !== null && s !== side) return null;
        const pts = ids.map((i) => points[i]);
        if (
          pts.some(
            (p) =>
              !p ||
              !(p.visibility >= 0.7) ||
              !(p.x >= pad && p.x <= 1 - pad && p.y >= 0.04 && p.y <= 0.96),
          )
        )
          return null;
        const [a, b, c] = pts;
        const ax = (a.x - b.x) * w,
          ay = (a.y - b.y) * h,
          cx = (c.x - b.x) * w,
          cy = (c.y - b.y) * h;
        const ab = Math.hypot(ax, ay),
          cb = Math.hypot(cx, cy);
        if (Math.min(ab, cb) < 0.04 * Math.min(w, h)) return null;
        const cosine = (ax * cx + ay * cy) / (ab * cb);
        return {
          angle: (Math.acos(Math.min(1, Math.max(-1, cosine))) * 180) / Math.PI,
          side: s,
          score: Math.min(...pts.map((p) => p.visibility)),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);
    return candidates[0] || null;
  }
  class Tracker {
    constructor() {
      this.reset();
    }
    reset() {
      this.base = null;
      this.side = null;
      this.samples = [];
      this.peak = 0;
      this.last = null;
      this.filtered = null;
      this.reached = false;
      this.overSince = null;
    }
    frame(sample, now, target) {
      if (!sample || (this.last !== null && now - this.last > 650)) {
        this.samples = [];
        this.filtered = null;
        this.overSince = null;
        if (this.base === null) this.side = null;
      }
      this.last = now;
      if (!sample || (this.side !== null && sample.side !== this.side))
        return "Keep the working side visible inside the guide.";
      if (this.base === null) {
        this.side = sample.side;
        if (
          this.samples.length &&
          Math.abs(sample.angle - this.samples[0].angle) > 4
        )
          this.samples = [];
        this.samples.push({ angle: sample.angle, now });
        if (now - this.samples[0].now < 1500 || this.samples.length < 5)
          return "Hold the starting position still to calibrate.";
        this.base =
          this.samples.reduce((n, x) => n + x.angle, 0) / this.samples.length;
        return "Baseline set. Move at a comfortable pace.";
      }
      const value = Math.max(0, this.base - sample.angle);
      this.filtered =
        this.filtered === null ? value : 0.6 * value + 0.4 * this.filtered;
      this.peak = Math.max(this.peak, this.filtered);
      if (this.filtered >= target) {
        this.overSince ??= now;
        if (now - this.overSince >= 300) this.reached = true;
      } else this.overSince = null;
      if (this.filtered < 5) this.reached = false;
      return (
        (this.reached ? "Target reached. " : "") +
        Math.round(this.filtered) +
        "° of bend · " +
        target +
        "° target · " +
        Math.round(this.peak) +
        "° peak"
      );
    }
  }
  return { modes, measurement, Tracker };
})();
if (typeof module !== "undefined") module.exports = RangePractice;
