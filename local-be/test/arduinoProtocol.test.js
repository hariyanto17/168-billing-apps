const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  ARDUINO_RELAY_COUNT,
  createRelayCommand,
  parseArduinoStatus,
  validateRelayResponse,
} = require("../dist/local-be/src/services/arduinoProtocol");

test("builds Arduino commands only for channels 1 through 15", () => {
  assert.equal(ARDUINO_RELAY_COUNT, 15);
  assert.equal(createRelayCommand(1, "ON"), "ON 1");
  assert.equal(createRelayCommand(15, "OFF"), "OFF 15");
  for (const channel of [0, 16, 1.5, Number.NaN]) {
    assert.throws(() => createRelayCommand(channel, "ON"), RangeError);
  }
});

test("requires the exact Arduino relay acknowledgement", () => {
  assert.doesNotThrow(() => validateRelayResponse("OK RELAY 15 ON", 15, "ON"));
  assert.throws(
    () => validateRelayResponse("ERROR INVALID_CHANNEL", 16, "ON"),
    /Arduino rejected relay command/
  );
  assert.throws(
    () => validateRelayResponse("OK RELAY 1 OFF", 1, "ON"),
    /Unexpected Arduino relay response/
  );
});

test("parses exactly 15 ordered Arduino STATUS entries", () => {
  const states = Array.from({ length: 15 }, (_, index) => {
    const channel = index + 1;
    return `${channel}=${channel === 1 || channel === 15 ? "ON" : "OFF"}`;
  }).join(",");

  assert.deepEqual(parseArduinoStatus(`OK STATUS ${states}`), {
    1: "ON",
    2: "OFF",
    3: "OFF",
    4: "OFF",
    5: "OFF",
    6: "OFF",
    7: "OFF",
    8: "OFF",
    9: "OFF",
    10: "OFF",
    11: "OFF",
    12: "OFF",
    13: "OFF",
    14: "OFF",
    15: "ON",
  });
  assert.throws(() => parseArduinoStatus("OK STATUS 1=OFF"), /Expected 15/);
  assert.throws(
    () => parseArduinoStatus(`OK STATUS ${states.replace("1=ON", "2=ON")}`),
    /Unexpected Arduino STATUS entry/
  );
});
