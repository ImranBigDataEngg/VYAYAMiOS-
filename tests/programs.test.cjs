const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../app/src/main/assets/programs.js");
const V = require("../app/src/main/assets/core.js");
const profile = {
  goal: "fitness",
  experience: "new",
  equipment: "bell",
  days: "2",
  minutes: "25",
};

test("every supported profile yields scheduled sessions within the time budget", () => {
  for (const goal of Object.keys(P.fields.goal.choices))
    for (const experience of Object.keys(P.fields.experience.choices))
      for (const equipment of Object.keys(P.fields.equipment.choices))
        for (const days of Object.keys(P.fields.days.choices))
          for (const minutes of Object.keys(P.fields.minutes.choices)) {
            const plan = P.suggest(
              { goal, experience, equipment, days, minutes },
              V.catalog,
            );
            assert.equal(
              plan.flatMap((r) => r.schedule.split(" · ")).length,
              Number(days),
            );
            for (const r of plan) {
              assert.ok(r.estimatedMinutes <= Number(minutes));
              assert.ok(r.moves.length >= 2);
              for (const m of r.moves) {
                assert.ok(V.catalog.some((c) => c.id === m.id));
                if (equipment === "body") assert.equal(m.equipment, "body");
                assert.ok(
                  m.sets >= 1 && m.sets <= (experience === "new" ? 2 : 3),
                );
              }
            }
          }
});
test("a changed training goal changes prescriptions and invalid profiles produce no plan", () => {
  const first = (goal) =>
    P.suggest({ ...profile, goal }, V.catalog)[0].moves[0];
  assert.ok(first("strength").target < first("endurance").target);
  assert.ok(first("strength").rest > first("endurance").rest);
  for (const bad of [
    null,
    {},
    { ...profile, days: "9" },
    { ...profile, goal: "constructor" },
  ])
    assert.throws(() => P.suggest(bad, V.catalog));
});
test("saving a plan preserves existing routines, edits and active workout snapshots", () => {
  const s = V.fresh(),
    plan = P.suggest(profile, V.catalog);
  V.start(s, s.routines[0]);
  const before = JSON.stringify(s.active);
  P.add(s, plan);
  assert.equal(s.routines.length, 4);
  s.routines[2].moves[0].target = 19;
  P.add(s, plan);
  assert.equal(s.routines.length, 4);
  assert.equal(s.routines[2].moves[0].target, 19);
  assert.notEqual(plan[0].moves[0].target, 19);
  assert.equal(JSON.stringify(s.active), before);
});
test("focused plans target each goal for both equipment choices and save independently", () => {
  const required = {
    weightloss: ["squat", "goblet"],
    abs: ["deadbug", "plank"],
    shoulders: ["pike", "wallslide"],
    legs: ["calfraise"],
    biceps: ["selfcurl", "curl"],
    waist: ["sideplank"],
    grip: ["wristext", "wristflex"],
  };
  const state = V.fresh();
  for (const [goal, targets] of Object.entries(required)) {
    for (const equipment of ["body", "bell"]) {
      const plan = P.suggest({ ...profile, goal, equipment }, V.catalog);
      assert.equal(plan.length, 1);
      const ids = plan[0].moves.map((move) => move.id);
      assert.ok(targets.some((id) => ids.includes(id)));
      assert.ok(plan[0].moves.every((m) => m.cue && m.target > 0));
      P.add(state, plan);
      P.add(state, plan);
    }
  }
  assert.equal(state.routines.length, 16);
});
