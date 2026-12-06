const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { test } = require("node:test");

const {
  createSleepPreventionController,
} = require("../dist/local-be/src/services/sleepPrevention");

test("Local sleep prevention starts once for active sessions and stops when idle", () => {
  const child = new EventEmitter();
  let killed = false;
  child.kill = () => {
    killed = true;
    return true;
  };
  const calls = [];
  const controller = createSleepPreventionController({
    platform: "darwin",
    pid: 123,
    spawn: (...args) => {
      calls.push(args);
      return child;
    },
  });

  controller.setActive(true);
  controller.setActive(true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], [
    "/usr/bin/caffeinate",
    ["-i", "-w", "123"],
    { stdio: "ignore" },
  ]);

  controller.setActive(false);
  assert.equal(killed, true);
});

test("Local sleep prevention does not spawn an inhibitor on unsupported platforms", () => {
  let spawned = false;
  const controller = createSleepPreventionController({
    platform: "linux",
    spawn: () => {
      spawned = true;
      throw new Error("Unexpected spawn");
    },
  });

  controller.setActive(true);
  controller.setActive(false);
  assert.equal(spawned, false);
});

test("Local sleep prevention uses the Windows system execution-state API", () => {
  const child = new EventEmitter();
  child.kill = () => true;
  const calls = [];
  const controller = createSleepPreventionController({
    platform: "win32",
    pid: 456,
    spawn: (...args) => {
      calls.push(args);
      return child;
    },
  });

  controller.setActive(true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "powershell.exe");
  assert.equal(calls[0][1][0], "-NoProfile");
  assert.equal(calls[0][1][1], "-NonInteractive");
  assert.equal(calls[0][1][2], "-Command");
  assert.match(calls[0][1][3], /SetThreadExecutionState/);
  assert.match(calls[0][1][3], /GetProcessById\(456\)/);

  controller.setActive(false);
});
