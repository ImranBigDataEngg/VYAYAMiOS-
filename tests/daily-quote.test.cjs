const test = require("node:test");
const assert = require("node:assert/strict");
const {forDate} = require("../app/src/main/assets/daily-quote.js");

test("local days select attributed quotes consistently across midnight and year boundaries", () => {
  for (let offset = 0; offset < 370; offset++) {
    const morning = new Date(2026, 11, 1 + offset, 0);
    const evening = new Date(2026, 11, 1 + offset, 23, 59);
    const tomorrow = new Date(2026, 11, 2 + offset);
    assert.deepEqual(forDate(morning), forDate(evening));
    assert.notEqual(forDate(evening)[0], forDate(tomorrow)[0]);
    assert.ok(forDate(morning).every(Boolean));
  }
});
