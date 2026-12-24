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
  now += 500;
  await flasher.tick();
  now += 500;
  await flasher.tick();
  now += 500;
  await flasher.tick();
  now += 500;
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
  now += 500;
  await flasher.tick();
  updateRelayState(tableId, { endTime: new Date(now + 10 * 60 * 1000 + 1) });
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
  now += 500;
  await flasher.tick();
  updateRelayState(tableId, { on: false });
  await flasher.tick();

  assert.deepEqual(commands, [{ relay: 2, on: false }]);
  await flasher.stop();
  resetRelay(tableId);
});
