const assert = require("node:assert/strict");
const { test } = require("node:test");

const { createRelayOffHandler } = require("../dist/local-be/src/services/transactionHelper");
const {
  getRelayState,
  resetRelay,
  updateRelayState,
} = require("../dist/local-be/src/services/relayState");

test("retries billing finalization after the relay has already stopped", async () => {
  const tableId = "finalization-retry-test";
  let attempts = 0;
  const pendingRetries = [];
  const retryDelays = [];

  resetRelay(tableId);
  updateRelayState(tableId, {
    billingSessionId: "00000000-0000-4000-8000-000000000001",
    on: false,
    startTime: new Date(0),
    tableId,
    relay: 1,
    location: "vip2",
  });

  const handleRelayOff = createRelayOffHandler(
    async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("temporary database failure");
    },
    (callback, delayMs) => {
      pendingRetries.push(callback);
      retryDelays.push(delayMs);
      return {};
    }
  );

  await assert.rejects(handleRelayOff(tableId, 1, "vip2"));
  assert.equal(getRelayState()[tableId].billingSessionId, "00000000-0000-4000-8000-000000000001");
  assert.equal(pendingRetries.length, 1);

  await pendingRetries.shift()();
  await pendingRetries.shift()();

  assert.equal(attempts, 3);
  assert.deepEqual(retryDelays, [5000, 10000]);
  assert.equal(getRelayState()[tableId].billingSessionId, undefined);
});
