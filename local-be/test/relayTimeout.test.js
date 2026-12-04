const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  createRelayTimeoutHandler,
} = require("../dist/local-be/src/services/relayTimeout");
const {
  resetRelay,
  updateRelayState,
} = require("../dist/local-be/src/services/relayState");

test("automatic timeout stops hardware before finalizing the session", async () => {
  const tableId = "automatic-timeout-test";
  const events = [];
  resetRelay(tableId);
  updateRelayState(tableId, {
    billingSessionId: "00000000-0000-4000-8000-000000000002",
    on: true,
    endTime: new Date(1000),
    startTime: new Date(0),
    tableId,
    relay: 2,
    location: "vip2",
  });

  const handleTimeout = createRelayTimeoutHandler({
    now: () => 2000,
    markBillingSessionStopping: async () => {
      events.push("stopping");
    },
    sendRelay: async (relayNumber, on) => {
      events.push(`relay-${relayNumber}-${on ? "on" : "off"}`);
    },
    handleRelayOff: async () => {
      events.push("finalize");
    },
    saveStateToFile: () => {
      events.push("save");
    },
  });

  await handleTimeout(tableId, () => events.push("broadcast"), {});

  assert.deepEqual(events, [
    "stopping",
    "relay-2-off",
    "finalize",
    "save",
    "broadcast",
  ]);
});
