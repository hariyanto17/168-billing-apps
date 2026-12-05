const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  getCloudSharedSecret,
} = require("../dist/local-be/src/services/authService");

const originalSecret = process.env.LOCAL_CLOUD_SHARED_SECRET;
const validSecret = "test-only-shared-secret-with-at-least-32-bytes";

test("Local requires the shared Cloud secret from its environment", () => {
  try {
    delete process.env.LOCAL_CLOUD_SHARED_SECRET;
    assert.throws(getCloudSharedSecret, {
      code: "AUTH_CONFIGURATION_MISSING",
    });

    process.env.LOCAL_CLOUD_SHARED_SECRET = "too-short";
    assert.throws(getCloudSharedSecret, {
      code: "AUTH_CONFIGURATION_MISSING",
    });

    process.env.LOCAL_CLOUD_SHARED_SECRET = validSecret;
    assert.equal(getCloudSharedSecret(), validSecret);
  } finally {
    if (originalSecret === undefined) {
      delete process.env.LOCAL_CLOUD_SHARED_SECRET;
    } else {
      process.env.LOCAL_CLOUD_SHARED_SECRET = originalSecret;
    }
  }
});
