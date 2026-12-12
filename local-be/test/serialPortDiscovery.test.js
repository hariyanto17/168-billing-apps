const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  getArduinoPortCandidates,
} = require("../dist/local-be/src/config/serialPortDiscovery");

test("auto discovery selects USB serial ports and prefers macOS callout paths", () => {
  assert.deepEqual(
    getArduinoPortCandidates("auto", [
      { path: "COM1" },
      {
        path: "COM5",
        vendorId: "1A86",
        productId: "7523",
        pnpId: "USB\\VID_1A86&PID_7523",
      },
      {
        path: "/dev/tty.usbserial-10",
        vendorId: "1a86",
        productId: "7523",
      },
      { path: "/dev/cu.Bluetooth-Incoming-Port" },
    ]),
    ["COM5", "/dev/cu.usbserial-10"]
  );
});

test("a configured serial path bypasses automatic discovery", () => {
  assert.deepEqual(getArduinoPortCandidates("COM12", []), ["COM12"]);
});
