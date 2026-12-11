const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  isHardwareDisabled,
  isPrinterDisabled,
} = require("../dist/local-be/src/config/hardwareMode");

test("hardware bypass is enabled only by the explicit Development flag", () => {
  assert.equal(
    isHardwareDisabled({ NODE_ENV: "development", DISABLE_HARDWARE: "true" }),
    true
  );
  assert.equal(
    isHardwareDisabled({ NODE_ENV: "development", DISABLE_HARDWARE: "false" }),
    false
  );
  assert.equal(
    isHardwareDisabled({ NODE_ENV: "production", DISABLE_HARDWARE: "true" }),
    false
  );
});

test("printer can be enabled in Development without enabling other hardware", () => {
  assert.equal(
    isPrinterDisabled({
      NODE_ENV: "development",
      ENABLE_PRINTER_IN_DEVELOPMENT: "false",
    }),
    true
  );
  assert.equal(
    isPrinterDisabled({
      NODE_ENV: "development",
      ENABLE_PRINTER_IN_DEVELOPMENT: "true",
    }),
    false
  );
  assert.equal(
    isPrinterDisabled({
      NODE_ENV: "production",
      ENABLE_PRINTER_IN_DEVELOPMENT: "false",
    }),
    false
  );
});
