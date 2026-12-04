const assert = require("node:assert/strict");
const { test } = require("node:test");
const { isHardwareDisabled } = require("../dist/local-be/src/config/hardwareMode");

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
