"use strict";
const V = (() => {
  const catalog = [
    [
      "goblet",
      "Goblet squat",
      "Squat",
      "reps",
      false,
      "Hold the bell close to your chest. Keep your whole foot in contact with the floor as you sit down and stand.",
    ],
    [
      "deadlift",
      "Kettlebell deadlift",
      "Hinge",
      "reps",
      false,
      "Center the handle between your feet. Move your hips back, take the handle with both hands and stand tall.",
    ],
    [
      "row",
      "Supported one-arm row",
      "Pull",
      "reps",
      true,
      "Brace your free hand on a stable support. Draw the bell toward your hip while keeping your chest steady.",
    ],
    [
      "press",
      "Single-arm floor press",
      "Push",
      "reps",
      true,
      "Lie on the floor with the bell racked and wrist stacked over elbow. Press upward, then lower with control.",
    ],
    [
      "lunge",
      "Goblet reverse lunge",
      "Lunge",
      "reps",
      true,
      "Hold the bell at your chest. Step one foot back and return with control. Log the side of the front leg.",
    ],
    [
      "carry",
      "Suitcase carry in place",
      "Carry",
      "sec",
      true,
      "Hold the bell by one side. Stand tall and march slowly in place. Switch hands for the other side.",
    ],
    [
      "squat",
      "Bodyweight squat",
      "Squat",
      "reps",
      false,
      "Place feet comfortably apart. Bend hips and knees together and stand through your whole foot.",
    ],
    [
      "pushup",
      "Push-up",
      "Push",
      "reps",
      false,
      "Set your hands under your shoulders. Keep your trunk steady as you lower and press up.",
    ],
    [
      "deadbug",
      "Dead bug",
      "Core",
      "reps",
      true,
      "Lie on your back with arms up and knees bent. Slowly extend opposite arm and leg without arching your back, then return. Log the moving leg.",
    ],
    [
      "plank",
      "Forearm plank",
      "Core",
      "sec",
      false,
      "Place elbows below shoulders. Keep hips in line with your torso and breathe steadily. Lower your knees for support if needed.",
    ],
    [
      "sideplank",
      "Bent-knee side plank",
      "Core",
      "sec",
      true,
      "Lie on your side with knees bent and elbow below shoulder. Lift your hips to form a line from shoulder to knee. Log the supporting side.",
    ],
    [
      "pike",
      "Pike push-up",
      "Push",
      "reps",
      false,
      "From hands and feet, lift your hips high. Bend your elbows to lower your head between your hands, then press up within a comfortable range.",
    ],
    [
      "wallslide",
      "Wall slide",
      "Shoulders",
      "reps",
      false,
      "Face a wall with forearms resting on it. Slide them upward without shrugging or arching your back, then lower slowly.",
    ],
    [
      "calfraise",
      "Standing calf raise",
      "Calves",
      "reps",
      false,
      "Stand with feet hip-width apart. Use a wall for balance, rise onto the balls of both feet, pause, then slowly lower your heels.",
    ],
    [
      "selfcurl",
      "Self-resisted biceps curl",
      "Pull",
      "reps",
      true,
      "Keep one elbow beside your ribs, palm up. Press down gently with the opposite hand while bending and straightening the working arm. Switch sides.",
    ],
    [
      "curl",
      "Two-hand kettlebell curl",
      "Pull",
      "reps",
      false,
      "Grip the sides of the handle with both hands. Keep elbows close to your ribs as you curl the bell up and lower it slowly.",
    ],
    [
      "curlhold",
      "Self-resisted curl hold",
      "Pull",
      "sec",
      true,
      "Hold one elbow bent at a right angle, palm up. Press down with the other hand and resist without moving. Breathe and switch sides.",
    ],
    [
      "wristext",
      "Self-resisted wrist extension",
      "Forearms",
      "reps",
      true,
      "Rest your forearm on your thigh, palm down. Lift the back of your hand against gentle pressure from the other hand. Lower slowly.",
    ],
    [
      "wristflex",
      "Self-resisted wrist flexion",
      "Forearms",
      "reps",
      true,
      "Rest your forearm on your thigh, palm up. Curl your palm toward you against gentle pressure from the other hand. Lower slowly.",
    ],
    ["halo", "Kettlebell halo", "Shoulders", "reps", false, "Hold a light bell by the handle at chest height. Circle it slowly around your head with clearance, keeping your head and ribs still. One circle is one rep. Alternate directions."],
    ["swing", "Two-hand kettlebell swing", "Hinge", "reps", false, "Hinge and hike the bell between your thighs. Drive through your hips and let the bell float toward chest height. Hinge again as the bell returns."],
    ["goodmorning", "Kettlebell good morning", "Hinge", "reps", false, "Hug the bell to your chest. Soften your knees and send your hips back with a long spine. Stop at a comfortable hamstring stretch and stand tall."],
    ["overheadpress", "Single-arm kettlebell overhead press", "Push", "reps", true, "Start with the bell resting against the outside of your forearm at shoulder height. Keep your wrist straight and ribs stacked over hips. Press up smoothly, lower to your shoulder, then switch arms after the set."],
    ["dbcurl", "Dumbbell curl", "Biceps", "reps", false, "Keep one dumbbell in each hand and elbows near your sides. Curl both weights without swinging, then lower slowly.", "db"],
    ["dbpress", "Single-arm dumbbell press", "Push", "reps", true, "Hold a dumbbell at shoulder height. Stand tall, press overhead without leaning, and lower with control. Switch arms.", "db"],
    ["bbcurl", "Barbell curl", "Biceps", "reps", false, "Hold the bar with palms forward and hands about shoulder width. Keep elbows still as you curl and lower the bar.", "bar"],
    ["bblift", "Barbell deadlift", "Hinge", "reps", false, "Stand with the bar over midfoot. Hinge, brace and grip just outside your legs. Stand keeping the bar close, then hinge to lower.", "bar"],
    ["bandcurl", "Resistance band curl", "Biceps", "reps", false, "Stand on the middle of the band and hold an end in each hand. Curl with elbows close to your ribs and return slowly.", "band"],
    ["bandpress", "Single-arm band press", "Push", "reps", true, "Secure the band under your working-side foot. Start at shoulder height, press overhead with steady ribs and lower slowly. Switch sides.", "band"],
    ["mountain", "Mountain", "Yoga", "sec", false, "Stand with feet comfortable and knees soft. Lengthen through the crown of your head and breathe evenly.", "body", "Tadasana", "Standing"],
    ["chair", "Chair", "Yoga", "sec", false, "Sit your hips back a little and bend your knees in line with your toes. Keep your heels grounded.", "body", "Utkatasana", "Standing"],
    ["fold", "Standing forward fold", "Yoga", "sec", false, "Soften your knees and hinge from the hips. Rest your hands on your shins if the floor feels far away.", "body", "Uttanasana", "Standing"],
    ["tree", "Tree", "Yoga", "sec", false, "Stand beside a wall. Rest one foot near the opposite ankle or inner calf, away from the knee joint. Change legs halfway.", "body", "Vrksasana", "Balancing"],
    ["easyseat", "Easy seat", "Yoga", "sec", false, "Sit on a folded towel with legs comfortably crossed. Let your shoulders drop as you breathe.", "body", "Sukhasana", "Seated"],
    ["staff", "Staff", "Yoga", "sec", false, "Extend both legs forward with a soft bend in the knees. Place your hands beside your hips and sit tall.", "body", "Dandasana", "Seated"],
    ["butterfly", "Butterfly", "Yoga", "sec", false, "Bring the soles of your feet together. Let your knees open comfortably without pushing them down.", "body", "Baddha Konasana", "Seated"],
    ["child", "Child’s pose", "Yoga", "sec", false, "From hands and knees, ease your hips toward your heels. Support your forehead or hips as needed.", "body", "Balasana", "Kneeling"],
    ["catcow", "Cat and cow", "Yoga", "sec", false, "On hands and knees, inhale into a gentle arch and exhale as you round your back. Move with your breath.", "body", "Marjaryasana–Bitilasana", "Kneeling"],
    ["sphinx", "Sphinx", "Yoga", "sec", false, "Lie on your belly with elbows near your shoulders. Press your forearms down and lift your chest comfortably.", "body", "Salamba Bhujangasana", "Prone"],
    ["bridge", "Bridge", "Yoga", "sec", false, "Lie on your back with knees bent. Press through both feet and lift the hips gently. Keep your neck still.", "body", "Setu Bandhasana", "Supine"],
    ["rest", "Resting pose", "Yoga", "sec", false, "Lie comfortably on your back. Support your knees if helpful. Relax your jaw and let the breath settle.", "body", "Savasana", "Supine"],
  ].map(([id, name, pattern, unit, each, cue, tool, sanskrit, stance]) => ({
    id,
    name,
    pattern,
    unit,
    each,
    cue,
    ...(stance ? {sanskrit, stance} : {}),
    equipment: tool || ([
      "halo", "swing", "goodmorning", "overheadpress",
      "goblet",
      "deadlift",
      "row",
      "press",
      "lunge",
      "carry",
      "curl",
    ].includes(id)
      ? "bell"
      : "body"),
  }));
  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  const move = (id, sets, target, rest) => ({
    ...catalog.find((x) => x.id === id),
    sets,
    target,
    rest,
  });
  function quickRoutine(profile) {
    const primary = profile?.equipment === "body" ? profile.extraTools?.[0] || "body" : profile?.equipment;
    if (["db","bar","band"].includes(primary)) {
      const first = catalog.find(m => m.equipment === primary);
      return {id:"quick-" + primary, name:"Equipment workout",
        moves:[move("squat", 2, 8, 45), move(first.id, 2, 8, 45)]};
    }
    const bodyweight = primary === "body";
    return {
      id: "quick-" + (bodyweight ? "body" : "bell"),
      name: bodyweight ? "Bodyweight starter" : "One-bell starter",
      moves: bodyweight
        ? [move("squat", 3, 8, 60), move("pushup", 2, 6, 60)]
        : [
            move("squat", 2, 8, 45),
            move("deadlift", 2, 8, 45),
            move("carry", 1, 20, 45),
          ],
    };
  }
  const fresh = () => ({
    version: 1,
    routines: [
      {
        id: "foundation",
        name: "Single-bell foundations",
        moves: [
          move("goblet", 3, 8, 60),
          move("row", 2, 8, 45),
          move("carry", 2, 30, 45),
        ],
      },
      {
        id: "strength",
        name: "Hinge & press",
        moves: [
          move("deadlift", 3, 8, 60),
          move("press", 2, 8, 45),
          move("lunge", 2, 6, 60),
        ],
      },
    ],
    active: null,
    history: [],
    measurements: [],
    unit: "cm",
    guide: 78,
    targets: {},
  });
  const copy = (x) => JSON.parse(JSON.stringify(x));
  function valid(value, min, max, whole = false) {
    return (
      String(value).trim() !== "" &&
      Number.isFinite(Number(value)) &&
      +value >= min &&
      +value <= max &&
      (!whole || Number.isInteger(+value))
    );
  }
  function start(state, r, now = Date.now()) {
    if (state.active || !r.moves.length)
      throw Error("Finish your current session first.");
    const exercises = r.moves.map((m) => ({
      ...copy(m),
      rows: Array.from({ length: m.sets }, (_, i) =>
        (m.each ? ["L", "R"] : [""]).map((side) => ({
          set: i + 1,
          side,
          amount: m.target,
          kg: 0,
          done: false,
        })),
      ).flat(),
    }));
    state.active = {
      id: uid(),
      name: r.name,
      routineId: r.id,
      userNamed: !!r.userNamed,
      started: now,
      restUntil: 0,
      exercises,
    };
  }
  const rows = (s) => s.exercises.flatMap((m) => m.rows);
  function finish(state, now = Date.now()) {
    const s = state.active;
    if (!s || !rows(s).some((x) => x.done)) return false;
    state.history.unshift({ ...s, ended: now, restUntil: 0 });
    state.active = null;
    return true;
  }
  function reading(state, site, value, unit, day) {
    const cm = Number(value) * (unit === "in" ? 2.54 : 1);
    if (!valid(value, 0.01, 1000) || cm <= 0 || cm > 400)
      throw Error("Enter a measurement above 0 and up to 400 cm (157.48 in).");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day + "T00:00:00Z").toISOString().slice(0, 10) !== day
    )
      throw Error("Choose a valid date.");
    state.measurements.unshift({ id: uid(), site, cm, day });
  }
  function bySite(state, site) {
    return state.measurements
      .filter((x) => x.site === site)
      .sort((a, b) => b.day.localeCompare(a.day));
  }
  function shoulderTilt(p, w, h, guide) {
    const pts = [11, 12, 23, 24].map((i) => p?.[i]);
    if (
      !w ||
      !h ||
      pts.some(
        (a) =>
          !a ||
          !Number.isFinite(a.x) ||
          !Number.isFinite(a.y) ||
          !(a.visibility >= 0.7),
      )
    )
      return null;
    const pad = (1 - guide / 100) / 2;
    if (pts.some((a) => a.x < pad || a.x > 1 - pad || a.y < 0.04 || a.y > 0.96))
      return null;
    const [left, right, lh, rh] = pts;
    if (
      Math.abs(left.x - right.x) < 0.1 ||
      ((lh.y + rh.y - left.y - right.y) * h) / 2 < 0.12 * h
    )
      return null;
    return (
      (Math.atan2((left.y - right.y) * h, Math.abs(left.x - right.x) * w) *
        180) /
      Math.PI
    );
  }
  class Coach {
    constructor() {
      this.reset();
    }
    reset() {
      this.base = null;
      this.samples = [];
      this.since = null;
      this.sign = 0;
      this.last = null;
    }
    frame(angle, now) {
      if (this.last !== null && now - this.last > 650) {
        this.samples = [];
        this.since = null;
      }
      this.last = now;
      if (angle === null) {
        this.samples = [];
        this.since = null;
        return "Face the camera with both shoulders and hips inside the guide.";
      }
      if (this.base === null) {
        this.samples.push({ angle, now });
        if (
          this.samples.length > 1 &&
          Math.abs(angle - this.samples[0].angle) > 3
        )
          this.samples = [{ angle, now }];
        if (now - this.samples[0].now < 1500 || this.samples.length < 5)
          return "Stand still without the bell to set your baseline.";
        this.base =
          this.samples.reduce((sum, s) => sum + s.angle, 0) /
          this.samples.length;
        return "Baseline set. Pick up the bell and march in place.";
      }
      const delta = angle - this.base;
      if (Math.abs(delta) < 7) {
        this.since = null;
        return "Shoulder angle is close to your baseline.";
      }
      const sign = Math.sign(delta);
      if (this.since === null || this.sign !== sign) {
        this.since = now;
        this.sign = sign;
      }
      return now - this.since >= 900
        ? "Pause your march. Bring your shoulders back toward your starting position."
        : "Tracking shoulder angle…";
    }
  }
  return {
    catalog,
    uid,
    fresh,
    quickRoutine,
    copy,
    valid,
    start,
    finish,
    rows,
    reading,
    bySite,
    shoulderTilt,
    Coach,
  };
})();
if (typeof module !== "undefined") module.exports = V;
