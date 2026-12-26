const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  createRelayTransfer,
  RelayTransferError,
} = require("../dist/local/src/services/relayTransfer");

const createFixture = ({
  endTime = new Date(200_000),
  transferError,
  sendRelay = async () => undefined,
} = {}) => {
  const now = new Date(100_000);
  const events = [];
  const state = {
    source: {
      on: true,
      endTime,
      startTime: new Date(50_000),
      pricingTiers: [],
      promos: [],
      customerName: "Customer",
      tableId: "source",
      relay: 8,
      billingSessionId: "session-1",
      paymentType: "bb",
      paymentOption: "later",
      cashierName: "Cashier",
    },
    destination: {
      on: false,
      endTime: null,
      startTime: new Date(0),
      pricingTiers: [],
      promos: [],
      customerName: null,
      tableId: "destination",
      relay: 7,
      paymentType: "bb",
      paymentOption: "now",
      cashierName: "",
    },
  };

  const transfer = createRelayTransfer({
    getRelayState: () => state,
    withRelayLocks: async (_keys, operation) => operation(),
    sendRelay: async (relay, on) => {
      events.push(["relay", relay, on]);
      await sendRelay(relay, on);
    },
    transferBillingSession: async (fromTableId, relay) => {
      events.push(["transfer-db", fromTableId, relay.tableId]);
      if (transferError) throw transferError;
    },
    updateRelayState: (tableId, updates) => {
      state[tableId] = { ...state[tableId], ...updates };
      events.push(["update", tableId]);
    },
    resetRelay: (tableId) => {
      state[tableId] = {
        ...state[tableId],
        on: false,
        endTime: null,
        billingSessionId: undefined,
      };
      events.push(["reset", tableId]);
    },
    clearRelayTimer: (tableId) => events.push(["clear-timer", tableId]),
    scheduleRelayTimeout: (tableId, deadline) =>
      events.push(["schedule-timeout", tableId, deadline]),
    saveStateToFile: () => events.push(["save"]),
    now: () => now,
    delay: async () => undefined,
  });

  return { transfer, state, events, now };
};

test("moves the active session without changing its deadline", async () => {
  const { transfer, state, events } = createFixture();
  const broadcast = () => events.push(["broadcast"]);

  await transfer("source", "destination", broadcast, {});

  assert.equal(state.source.on, false);
  assert.equal(state.source.billingSessionId, undefined);
  assert.equal(state.destination.on, true);
  assert.equal(state.destination.billingSessionId, "session-1");
  assert.equal(state.destination.endTime.getTime(), 200_000);
  assert.deepEqual(
    events.filter((event) => event[0] === "relay"),
    [
      ["relay", 7, true],
      ["relay", 8, false],
    ]
  );
  assert.deepEqual(
    events.find((event) => event[0] === "schedule-timeout"),
    ["schedule-timeout", "destination", 200_000]
  );
  assert.equal(events.some((event) => event[0] === "transfer-db"), true);
});

test("restores the source and keeps the bill active if database transfer fails", async () => {
  const { transfer, state, events } = createFixture({
    transferError: new Error("database unavailable"),
  });

  await assert.rejects(
    transfer("source", "destination", () => events.push(["broadcast"]), {}),
    /Transfer failed before the billing session moved/
  );

  assert.equal(state.source.on, true);
  assert.equal(state.source.billingSessionId, "session-1");
  assert.equal(state.destination.on, false);
  assert.equal(events.some((event) => event[0] === "reset"), false);
  assert.equal(events.some((event) => event[0] === "schedule-timeout"), false);
  assert.deepEqual(
    events.filter((event) => event[0] === "relay"),
    [
      ["relay", 7, true],
      ["relay", 8, false],
      ["relay", 8, true],
      ["relay", 7, false],
    ]
  );
});

test("rejects an expired bill without toggling either relay", async () => {
  const { transfer, state, events } = createFixture({
    endTime: new Date(99_999),
  });

  await assert.rejects(
    transfer("source", "destination", () => undefined, {}),
    RelayTransferError
  );

  assert.equal(state.source.on, true);
  assert.equal(state.source.billingSessionId, "session-1");
  assert.equal(events.some((event) => event[0] === "relay"), false);
});

test("rolls back the transfer if the billing deadline passes during relay switching", async () => {
  let now;
  const fixture = createFixture({
    endTime: new Date(100_500),
    sendRelay: async (relay, on) => {
      if (relay === 8 && !on) now.setTime(100_501);
    },
  });
  now = fixture.now;

  await assert.rejects(
    fixture.transfer("source", "destination", () => undefined, {}),
    /source billing session expired during transfer/
  );

  assert.equal(fixture.state.source.on, true);
  assert.equal(fixture.state.source.billingSessionId, "session-1");
  assert.equal(fixture.state.destination.on, false);
  assert.equal(fixture.events.some((event) => event[0] === "transfer-db"), false);
  assert.deepEqual(
    fixture.events.filter((event) => event[0] === "relay"),
    [
      ["relay", 7, true],
      ["relay", 8, false],
      ["relay", 8, true],
      ["relay", 7, false],
    ]
  );
});

test("restores source if turning it off fails after destination was enabled", async () => {
  const { transfer, state, events } = createFixture({
    sendRelay: async (relay, on) => {
      if (relay === 8 && !on) throw new Error("source relay unavailable");
    },
  });

  await assert.rejects(
    transfer("source", "destination", () => undefined, {}),
    /Transfer failed before the billing session moved/
  );

  assert.equal(state.source.on, true);
  assert.equal(state.source.billingSessionId, "session-1");
  assert.equal(state.destination.on, false);
  assert.equal(events.some((event) => event[0] === "transfer-db"), false);
  assert.deepEqual(
    events.filter((event) => event[0] === "relay"),
    [
      ["relay", 7, true],
      ["relay", 8, false],
      ["relay", 8, false],
      ["relay", 8, false],
      ["relay", 8, true],
      ["relay", 7, false],
    ]
  );
});
