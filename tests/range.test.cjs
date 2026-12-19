const test = require("node:test"),
  assert = require("node:assert/strict"),
  R = require("../app/src/main/assets/range.js");
test("knee angle in video pixels, independent of frame dimensions", () => {
  for (const [w, h] of [
    [640, 480],
    [480, 640],
  ]) {
    const pts = [];
    [
      [23, 0, -80],
      [25, 0, 0],
      [27, 80, 0],
    ].forEach(
      ([id, x, y]) =>
        (pts[id] = { x: 0.5 + x / w, y: 0.5 + y / h, visibility: 1 }),
    );
    assert.equal(R.measurement(pts, w, h, 78, "knee").angle, 90);
    assert.equal(R.measurement(pts, w, h, 78, "knee", 1), null);
    pts[25].visibility = 0.6;
    assert.equal(R.measurement(pts, w, h, 78, "knee"), null);
  }
});
test("sustained bend compared to personal target and baseline recovery", () => {
  const t = new R.Tracker();
  for (let i = 0; i <= 1500; i += 100) t.frame({ angle: 175, side: 0 }, i, 65);
  assert.equal(t.base, 175);
  assert.match(t.frame({ angle: 105, side: 0 }, 1600, 65), /70° of bend/);
  assert.match(t.frame({ angle: 105, side: 0 }, 2000, 65), /Target reached/);
  assert.match(t.frame(null, 2200, 65), /guide/);
  assert.match(t.frame({ angle: 175, side: 0 }, 2300, 65), /0° of bend/);
  assert.equal(t.reached, false);
  assert.equal(t.peak, 70);
});
