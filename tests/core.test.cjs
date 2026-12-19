const test = require("node:test"),
  assert = require("node:assert/strict");
const V = require("../app/src/main/assets/core.js");
test("session snapshots, separate left and right, timed sets, single finish", () => {
  const s = V.fresh(),
    r = s.routines[0];
  V.start(s, r, 500);
  const [g, row, carry] = s.active.exercises;
  assert.equal(g.rows.length, 3);
  assert.deepEqual(
    row.rows.map((x) => x.side),
    ["L", "R", "L", "R"],
  );
  assert.equal(carry.unit, "sec");
  assert.throws(() => V.start(s, r));
  assert.equal(V.finish(s), false);
  row.rows[0].amount = 6;
  row.rows[0].done = true;
  row.rows[1].amount = 8;
  row.rows[1].done = true;
  r.name = "Renamed";
  r.moves[1].target = 3;
  const restored = JSON.parse(JSON.stringify(s));
  assert.equal(V.finish(restored, 700), true);
  assert.equal(V.finish(restored), false);
  assert.equal(restored.history.length, 1);
  const saved = restored.history[0];
  assert.equal(saved.name, "Single-bell foundations");
  assert.equal(saved.exercises[1].target, 8);
  assert.deepEqual(
    saved.exercises[1].rows.slice(0, 2).map((x) => x.amount),
    [6, 8],
  );
  assert.equal(saved.exercises[2].rows[0].done, false);
});
test("measurement units, independent site trends and chronological sort", () => {
  const s = V.fresh();
  V.reading(s, "Waist", 32, "in", "2026-01-02");
  V.reading(s, "Hip", 90, "cm", "2026-01-03");
  V.reading(s, "Waist", 82, "cm", "2026-01-01");
  const list = V.bySite(s, "Waist");
  assert.equal(list.length, 2);
  assert.equal(list[0].cm / 2.54, 32);
  assert.equal(list[1].cm, 82);
  for (const v of ["", "NaN", -3, 0, Infinity, 401])
    assert.throws(() => V.reading(s, "Hip", v, "cm", "2026-01-01"));
  assert.throws(() => V.reading(s, "Waist", 12, "cm", "2026-02-30"));
});
function points() {
  const p = [];
  [
    [11, 0.65, 0.35],
    [12, 0.35, 0.3],
    [23, 0.6, 0.7],
    [24, 0.4, 0.7],
  ].forEach(([i, x, y]) => (p[i] = { x, y, visibility: 0.95 }));
  return p;
}
test("video aspect ratio, cropping and confidence gate", () => {
  const p = points();
  assert.ok(Math.abs(V.shoulderTilt(p, 640, 480, 78) - 7.125) < 0.01);
  assert.ok(V.shoulderTilt(p, 480, 640, 78) > 10);
  p[12].visibility = 0.1;
  assert.equal(V.shoulderTilt(p, 640, 480, 78), null);
  p[12].visibility = 0.9;
  p[12].x = 0.1;
  assert.equal(V.shoulderTilt(p, 640, 480, 55), null);
  assert.equal(V.shoulderTilt(undefined, 640, 480, 78), null);
});
test("calibration and sustained cues in either direction; lost tracking resets dwell", () => {
  const c = new V.Coach();
  for (let t = 0; t <= 1500; t += 100) c.frame(3, t);
  assert.equal(c.base, 3);
  assert.match(c.frame(13, 1600), /Tracking/);
  c.frame(13, 2000);
  assert.match(c.frame(13, 2500), /Pause/);
  assert.match(c.frame(null, 2600), /guide/);
  assert.match(c.frame(13, 2650), /Tracking/);
  assert.match(c.frame(3, 2700), /close/);
  c.frame(-10, 2800);
  c.frame(-10, 3300);
  assert.match(c.frame(-10, 3700), /Pause/);
  c.reset();
  assert.equal(c.base, null);
});
