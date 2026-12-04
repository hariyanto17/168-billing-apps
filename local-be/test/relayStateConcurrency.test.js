const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  getRelayStartRejection,
  withRelayLocks,
} = require("../dist/local-be/src/services/relayState");

test("protects active and pending-finalization sessions from duplicate starts", () => {
  const active = {
    on: true,
    billingSessionId: "active-session",
  };
  const pendingFinalization = {
    on: false,
    billingSessionId: "stopping-session",
  };

  assert.equal(getRelayStartRejection(undefined, false), null);
  assert.match(getRelayStartRejection(active, false), /already active/);
  assert.match(
    getRelayStartRejection(pendingFinalization, false),
    /still being finalized/
  );
  assert.equal(getRelayStartRejection(active, true), null);
  assert.match(getRelayStartRejection(undefined, true), /inactive relay/);
  assert.match(
    getRelayStartRejection({ on: true }, true),
    /no persisted billing session/
  );
});

test("serializes concurrent operations for the same table", async () => {
  let releaseFirst;
  let notifyFirstStarted;
  let notifySecondStarted;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  const firstStarted = new Promise((resolve) => {
    notifyFirstStarted = resolve;
  });
  const secondStarted = new Promise((resolve) => {
    notifySecondStarted = resolve;
  });
  let secondHasStarted = false;

  const first = withRelayLocks(["table-a"], async () => {
    notifyFirstStarted();
    await firstGate;
  });
  await firstStarted;

  const second = withRelayLocks(["table-a"], async () => {
    secondHasStarted = true;
    notifySecondStarted();
  });

  try {
    await Promise.resolve();
    assert.equal(secondHasStarted, false);
  } finally {
    releaseFirst();
  }

  await Promise.all([first, second]);
  await secondStarted;
  assert.equal(secondHasStarted, true);
});

test("allows independent tables to proceed concurrently", async () => {
  let releaseFirst;
  let notifySecondStarted;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  const secondStarted = new Promise((resolve) => {
    notifySecondStarted = resolve;
  });

  const first = withRelayLocks(["table-a"], () => firstGate);
  const second = withRelayLocks(["table-b"], async () => {
    notifySecondStarted();
  });

  try {
    await secondStarted;
  } finally {
    releaseFirst();
  }

  await Promise.all([first, second]);
});
