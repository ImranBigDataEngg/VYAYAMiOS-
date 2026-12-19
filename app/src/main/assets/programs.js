"use strict";
const Programs = (() => {
  const focusedGoals = {
    weightloss: {
      name: "Weight loss",
      body: ["squat", "pushup", "deadbug", "calfraise"],
      bell: ["goblet", "row", "deadlift", "carry"],
      note: "Train the whole body at a sustainable pace. Regular activity and eating habits both contribute to weight management.",
    },
    abs: {
      name: "Six-pack abs",
      body: ["deadbug", "plank", "sideplank"],
      bell: ["deadbug", "plank", "carry"],
      note: "Build abdominal strength. Visible abs also depend on overall body fat and individual differences.",
    },
    shoulders: {
      name: "Bigger shoulders",
      body: ["pike", "wallslide", "pushup"],
      bell: ["pike", "row", "wallslide"],
      note: "Train shoulder pressing strength and control. Use a comfortable range during the pike push-up.",
    },
    legs: {
      name: "Thighs and calves",
      body: ["squat", "calfraise"],
      bell: ["goblet", "calfraise", "deadlift"],
      note: "Squats train the thighs. Pause at the top of each calf raise and lower slowly.",
    },
    biceps: {
      name: "Biceps",
      body: ["selfcurl", "curlhold"],
      bell: ["curl", "row", "curlhold"],
      note: "Train elbow flexion with controlled curls. Keep the upper arms steady as resistance increases.",
    },
    waist: {
      name: "Waist and obliques",
      body: ["sideplank", "squat", "deadbug"],
      bell: ["sideplank", "deadlift", "carry"],
      note: "These exercises strengthen the obliques and train the whole body. Losing love handles depends on overall fat loss; exercise cannot target fat loss at the waist.",
    },
    grip: {
      name: "Forearms and grip",
      body: ["wristext", "wristflex"],
      bell: ["carry", "wristext", "wristflex"],
      note: "Train the wrist muscles in both directions. Use gentle resistance and keep each repetition smooth.",
    },
  };
  const goalChoices = Object.fromEntries(
    Object.entries(focusedGoals).map(([id, goal]) => [id, goal.name]),
  );
  const fields = {
    goal: {
      label: "Training goal",
      choices: {
        fitness: "General fitness",
        strength: "Build strength",
        endurance: "Muscular endurance",
        ...goalChoices,
      },
    },
    experience: {
      label: "Strength-training experience",
      choices: { new: "Getting started", regular: "Training regularly" },
    },
    equipment: {
      label: "Available equipment",
      choices: { bell: "One kettlebell", body: "Bodyweight only", db: "Dumbbells", bar: "Barbell", band: "Resistance band" },
    },
    days: {
      label: "Training days per week",
      choices: { 1: "1 day", 2: "2 days", 3: "3 days" },
    },
    minutes: {
      label: "Time per session",
      choices: { 15: "15 minutes", 25: "25 minutes", 40: "40 minutes" },
    },
  };
  const schedules = { 1: ["Mon"], 2: ["Mon", "Thu"], 3: ["Mon", "Wed", "Fri"] };
  const settings = {
    weightloss: { reps: 10, rest: 60 },
    fitness: { reps: 10, rest: 60 },
    strength: { reps: 8, rest: 75 },
    endurance: { reps: 12, rest: 45 },
  };
  const workouts = [
    {
      key: "foundation",
      name: "Squat, pull & push",
      ids: ["goblet", "row", "pushup", "carry"],
    },
    {
      key: "hinge",
      name: "Hinge, press & pull",
      ids: ["deadlift", "press", "row", "lunge"],
    },
    {
      key: "unilateral",
      name: "Single-leg strength",
      ids: ["lunge", "row", "pushup", "deadlift"],
    },
  ];
  function inventory(profile) {
    const items = [profile.equipment, ...(Array.isArray(profile.extraTools) ? profile.extraTools : [])];
    return [...new Set(items.filter(id => Object.hasOwn(fields.equipment.choices, id)))];
  }
  function valid(profile) {
    return (
      !!profile &&
      Object.entries(fields).every(
        ([key, field]) =>
          typeof profile[key] === "string" &&
          Object.hasOwn(field.choices, profile[key]),
      )
    );
  }
  function estimate(moves) {
    // Allow for setup, transitions, both sides, and rests between work bouts.
    let seconds = 120;
    moves.forEach((m, i) => {
      const bouts = m.sets * (m.each ? 2 : 1);
      const work = m.target * (m.unit === "sec" ? 1 : 3);
      seconds += bouts * work + (bouts - 1) * m.rest;
      if (i < moves.length - 1) seconds += Math.max(30, m.rest);
    });
    return seconds;
  }
  function suggest(profile, catalog) {
    if (!valid(profile))
      throw Error("Choose a value for each training preference.");
    const { goal, experience, days, minutes } = profile;
    const focus = focusedGoals[goal];
    const timing = settings[goal] || settings.strength;
    const regular = experience === "regular";
    const available = inventory(profile);
    const equipment = available.includes("bell") ? "bell" : profile.equipment;
    const otherTools = available.filter(tool => !["body", "bell"].includes(tool));
    const candidates = otherTools.flatMap(tool => catalog.filter(m => m.equipment === tool));
    const relevant = {abs: ["Core"], shoulders: ["Push"], legs: ["Hinge"], biceps: ["Biceps"], grip: ["Hinge"], waist: ["Core"]}[goal];
    const matching = candidates.filter(m => !relevant || relevant.includes(m.pattern));
    const base = focus ? focus[available.includes("bell") ? "bell" : "body"] :
      available.includes("bell") ? workouts[0].ids : ["squat", "pushup", "deadbug"];
    const mixed = matching.length ? [matching[0].id, base[0], ...matching.slice(1).map(m => m.id), ...base.slice(1)] : base;
    const templates = otherTools.length
      ? [{key: available.join("-"), name: focus?.name || "Equipment workout", ids: mixed}]
      : focus
      ? [{ key: goal, name: focus.name, ids: focus[equipment] }]
      : equipment === "body"
        ? [
            {
              key: "body",
              name: "Bodyweight foundations",
              ids: ["squat", "pushup"],
            },
          ]
        : workouts.slice(0, Number(days));
    return templates.map((template, i) => {
      const count = Number(minutes) === 15 ? 3 : 4;
      const moves = template.ids.slice(0, count).map((id) => {
        const exercise = catalog.find((m) => m.id === id);
        const target =
          exercise.unit === "sec" ? (regular ? 30 : 20) : timing.reps;
        return { ...exercise, sets: 1, target, rest: timing.rest };
      });
      // If necessary shorten the menu before adding volume; never split a left/right pair.
      while (moves.length > 2 && estimate(moves) > Number(minutes) * 60)
        moves.pop();
      const limit = regular ? 3 : 2;
      for (let round = 1; round < limit; round++) {
        for (const move of moves) {
          move.sets++;
          if (estimate(moves) > Number(minutes) * 60) move.sets--;
        }
      }
      const id = [
        "suggested",
        equipment,
        template.key,
        goal,
        experience,
        minutes,
      ].join("-");
      return {
        id,
        name: focus
          ? focus.name
          : template.name + " · " + fields.goal.choices[goal],
        moves,
        schedule:
          focus || otherTools.length || equipment === "body"
            ? schedules[days].join(" · ")
            : schedules[days][i],
        estimatedMinutes: Math.ceil(estimate(moves) / 60),
      };
    });
  }
  function add(state, plan) {
    for (const { id, name, moves } of plan) {
      if (!state.routines.some((r) => r.id === id))
        state.routines.push({ id, name, moves: moves.map((m) => ({ ...m })) });
    }
  }
  return { inventory, fields, goalChoices, focusedGoals, valid, suggest, add };
})();
if (typeof module !== "undefined") module.exports = Programs;
