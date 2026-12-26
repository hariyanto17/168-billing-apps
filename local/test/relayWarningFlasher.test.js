const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  createRelayWarningFlasher,
} = require("../dist/local/src/services/relayWarningFlasher");
const {
  getRelayState,
  resetRelay,
  updateRelayState,
} = require("../dist/local/src/services/relayState");

const createActiveRelay = (tableId, endTime) => {
  resetRelay(tableId);
  updateRelayState(tableId, {
    billingSessionId: `${tableId}-session`,
    on: true,
    endTime: new Date(endTime),
    startTime: new Date(0),
    tableId,
    relay: 2,
  });
};

test("warning flasher blinks the physical relay in its final ten minutes", async () => {
  const tableId = "warning-flash-test";
  let now = 100_000;
  const commands = [];
  createActiveRelay(tableId, now + 10 * 60 * 1000 + 1);

  const flasher = createRelayWarningFlasher({
    now: () => now,
    sendRelay: async (relay, on) => commands.push({ relay, on }),
  });

  await flasher.tick();
  assert.deepEqual(commands, []);
  now += 1;
  await flasher.tick();
  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  now += 499;
  await flasher.tick();
  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  now += 1;
  await flasher.tick();

  assert.deepEqual(commands, [
    { relay: 2, on: false },
    { relay: 2, on: true },
  ]);
  assert.equal(getRelayState()[tableId].on, true);
  await flasher.stop();
  resetRelay(tableId);
});

test("warning flasher restores relay after an extension leaves the warning window", async () => {
  const tableId = "warning-flash-extension-test";
  let now = 100_000;
  const commands = [];
  createActiveRelay(tableId, now + 10 * 60 * 1000);

  const flasher = createRelayWarningFlasher({
    now: () => now,
    sendRelay: async (relay, on) => commands.push({ relay, on }),
  });

  await flasher.tick();
  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  updateRelayState(tableId, { endTime: new Date(now + 10 * 60 * 1000 + 1) });
  await flasher.tick();

  assert.deepEqual(commands, [
    { relay: 2, on: false },
    { relay: 2, on: true },
  ]);
  await flasher.stop();
  resetRelay(tableId);
});

test("keeps relay off for a full blink interval when the relay lock is delayed", async () => {
  const tableId = "warning-flash-lock-delay-test";
  let now = 100_000;
  const commands = [];
  let releaseLock;
  const lockGate = new Promise((resolve) => {
    releaseLock = resolve;
  });
  createActiveRelay(tableId, now + 9 * 60 * 1000);

  const flasher = createRelayWarningFlasher({
    now: () => now,
    sendRelay: async (relay, on) => commands.push({ relay, on }),
    withRelayLocks: async (_keys, operation) => {
      await lockGate;
      return operation();
    },
  });

  const firstTick = flasher.tick();
  now += 2_000;
  releaseLock();
  await firstTick;
  assert.deepEqual(commands, [{ relay: 2, on: false }]);

  await flasher.tick();
  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  now += 500;
  await flasher.tick();

  assert.deepEqual(commands, [
    { relay: 2, on: false },
    { relay: 2, on: true },
  ]);
  await flasher.stop();
  resetRelay(tableId);
});

test("warning flasher does not turn a stopped relay back on", async () => {
  const tableId = "warning-flash-stop-test";
  let now = 100_000;
  const commands = [];
  createActiveRelay(tableId, now + 10 * 60 * 1000);

  const flasher = createRelayWarningFlasher({
    now: () => now,
    sendRelay: async (relay, on) => commands.push({ relay, on }),
  });

  await flasher.tick();
  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  updateRelayState(tableId, { on: false });
  await flasher.tick();

  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  await flasher.stop();
  resetRelay(tableId);
});
