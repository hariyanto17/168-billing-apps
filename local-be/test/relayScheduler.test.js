const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  getDeadlineDelay,
} = require("../dist/local-be/src/services/relayScheduler");

test("clamps long relay deadlines to the maximum safe Node.js timeout", () => {
  assert.equal(getDeadlineDelay(10000, 0), 10000);
  assert.equal(getDeadlineDelay(2147483648, 0), 2147483647);
  assert.equal(getDeadlineDelay(500, 1000), 0);
});
