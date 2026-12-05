const assert = require("node:assert/strict");
const { test } = require("node:test");
const { resolveRelayCount } = require("../dist/shared/utils/relayCount");

test("relay count defaults to 16", () => {
  assert.equal(resolveRelayCount(undefined), 16);
});

test("relay count accepts a positive integer setting", () => {
  assert.equal(resolveRelayCount("12"), 12);
});

test("relay count rejects invalid settings", () => {
  assert.throws(() => resolveRelayCount("0"), /positive integer/);
  assert.throws(() => resolveRelayCount("not-a-number"), /positive integer/);
});
