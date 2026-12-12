const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");

const {
  getBillingRecoveryAction,
  recoverBillingSessions,
} = require("../dist/local-be/src/services/billingRecovery");
const {
  createRelayTimeoutHandler,
} = require("../dist/local-be/src/services/relayTimeout");
const {
  getRelayState,
  resetRelay,
} = require("../dist/local-be/src/services/relayState");

afterEach(() => {
  for (const tableId of Object.keys(getRelayState())) {
    resetRelay(tableId);
  }
});

const nowMs = Date.UTC(2026, 0, 1, 0);
const makeSession = (overrides = {}) => ({
  id: "00000000-0000-4000-8000-000000000003",
  table_id: "restart-recovery-test",
  relay_number: 3,
  status: "active",
  cashier_name: "test",
  customer_name: "test",
  payment_type: "tunai",
  payment_option: "later",
  selected_promo_id: null,
  pricing_snapshot: {
    pricingTiers: [{ from: "00:00", to: "23:59", price: 45000 }],
    promos: [],
    selectedPromoId: null,
  },
  billing_rule_snapshot: { businessTimezone: "Asia/Makassar" },
  started_at: new Date(nowMs - 60000),
  scheduled_end_at: new Date(nowMs + 60000),
  ...overrides,
});

test("classifies billing sessions for deterministic restart recovery", () => {
  assert.equal(
    getBillingRecoveryAction(
      { status: "starting", scheduled_end_at: new Date(nowMs + 60000) },
      nowMs
    ),
    "cancel_starting"
  );
  assert.equal(
    getBillingRecoveryAction(
      { status: "stopping", scheduled_end_at: new Date(nowMs + 60000) },
      nowMs
    ),
    "stop"
  );
  assert.equal(
    getBillingRecoveryAction(
      { status: "active", scheduled_end_at: new Date(nowMs - 1) },
      nowMs
    ),
    "stop"
  );
  assert.equal(
    getBillingRecoveryAction(
      { status: "active", scheduled_end_at: new Date(nowMs + 60000) },
      nowMs
    ),
    "restore"
  );
  assert.equal(
    getBillingRecoveryAction(
      { status: "active", scheduled_end_at: null },
      nowMs
    ),
    "restore"
  );
});

test("restores active and open-ended sessions from persisted rows", async () => {
  const active = makeSession();
  const openEnded = makeSession({
    id: "00000000-0000-4000-8000-000000000004",
    table_id: "open-ended-recovery-test",
    relay_number: 4,
    scheduled_end_at: null,
  });
  const sentCommands = [];
  const scheduled = [];

  resetRelay(active.table_id);
  resetRelay(openEnded.table_id);
  await recoverBillingSessions(
    () => undefined,
    {},
    new Date(nowMs),
    {
      getSessions: async () => [active, openEnded],
      sendRelay: async (relayNumber, on) => {
        sentCommands.push([relayNumber, on]);
      },
      scheduleTimeout: (tableId, deadlineMs) => {
        scheduled.push([tableId, deadlineMs]);
      },
      saveState: () => undefined,
    }
  );

  assert.deepEqual(sentCommands, [
    [3, true],
    [4, true],
  ]);
  assert.deepEqual(scheduled, [
    ["restart-recovery-test", nowMs + 60000],
  ]);
  assert.equal(getRelayState()[active.table_id].billingSessionId, active.id);
  assert.equal(getRelayState()[openEnded.table_id].endTime, null);
});

test("stops and finalizes an expired persisted session during recovery", async () => {
  const expired = makeSession({
    scheduled_end_at: new Date(nowMs - 1),
  });
  const sentCommands = [];
  let finalized = false;
  const timeoutHandler = createRelayTimeoutHandler({
    now: () => nowMs,
    markBillingSessionStopping: async () => undefined,
    sendRelay: async (relayNumber, on) => {
      sentCommands.push([relayNumber, on]);
    },
    handleRelayOff: async () => {
      finalized = true;
    },
    saveStateToFile: () => undefined,
  });

  resetRelay(expired.table_id);
  await recoverBillingSessions(
    () => undefined,
    {},
    new Date(nowMs),
    {
      getSessions: async () => [expired],
      handleTimeout: timeoutHandler,
      saveState: () => undefined,
    }
  );

  assert.deepEqual(sentCommands, [[3, false]]);
  assert.equal(finalized, true);
  assert.equal(getRelayState()[expired.table_id].on, false);
});

test("retries a persisted stopping session after restart", async () => {
  const stopping = makeSession({
    status: "stopping",
    scheduled_end_at: new Date(nowMs + 60000),
  });
  const sentCommands = [];
  let finalizationAttempts = 0;
  const retryingTimeout = createRelayTimeoutHandler({
    now: () => nowMs,
    markBillingSessionStopping: async () => undefined,
    sendRelay: async (relayNumber, on) => {
      sentCommands.push([relayNumber, on]);
    },
    handleRelayOff: async () => {
      finalizationAttempts += 1;
      throw new Error("temporary database failure");
    },
    saveStateToFile: () => undefined,
  });

  resetRelay(stopping.table_id);
  await recoverBillingSessions(
    () => undefined,
    {},
    new Date(nowMs),
    {
      getSessions: async () => [stopping],
      handleTimeout: retryingTimeout,
      saveState: () => undefined,
    }
  );
  assert.equal(finalizationAttempts, 1);
  assert.equal(getRelayState()[stopping.table_id].on, false);
  assert.equal(
    getRelayState()[stopping.table_id].billingSessionId,
    stopping.id
  );

  const recoveredTimeout = createRelayTimeoutHandler({
    now: () => nowMs,
    markBillingSessionStopping: async () => undefined,
    sendRelay: async (relayNumber, on) => {
      sentCommands.push([relayNumber, on]);
    },
    handleRelayOff: async () => {
      finalizationAttempts += 1;
    },
    saveStateToFile: () => undefined,
  });
  await recoverBillingSessions(
    () => undefined,
    {},
    new Date(nowMs),
    {
      getSessions: async () => [stopping],
      handleTimeout: recoveredTimeout,
      saveState: () => undefined,
    }
  );

  assert.equal(finalizationAttempts, 2);
  assert.deepEqual(sentCommands, [
    [3, false],
    [3, false],
  ]);
});

test("turns off and cancels sessions interrupted before activation", async () => {
  const starting = makeSession({
    status: "starting",
    table_id: "starting-recovery-test",
    relay_number: 5,
  });
  const events = [];
  resetRelay(starting.table_id);

  await recoverBillingSessions(
    () => undefined,
    {},
    new Date(nowMs),
    {
      getSessions: async () => [starting],
      sendRelay: async (relayNumber, on) => {
        events.push(["relay", relayNumber, on]);
      },
      cancelSession: async (_relay, reason) => {
        events.push(["cancel", reason]);
      },
      saveState: () => undefined,
    }
  );

  assert.deepEqual(events, [
    ["relay", 5, false],
    [
      "cancel",
      "Backend restarted before the billing session became active.",
    ],
  ]);
  assert.equal(getRelayState()[starting.table_id].on, false);
  assert.equal(
    getRelayState()[starting.table_id].billingSessionId,
    undefined
  );
});
