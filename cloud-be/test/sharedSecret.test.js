const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  requireLocalCloudSharedSecret,
} = require("../dist/cloud-be/src/middleware/auth");

const originalSecret = process.env.LOCAL_CLOUD_SHARED_SECRET;
const validSecret = "test-only-shared-secret-with-at-least-32-bytes";

const invokeMiddleware = (providedSecret) => {
  let nextCalled = false;
  let statusCode = 200;
  let responseBody;
  const request = {
    header: (name) =>
      name === "x-local-cloud-secret" ? providedSecret : undefined,
  };
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };
  requireLocalCloudSharedSecret(request, response, () => {
    nextCalled = true;
  });
  return { nextCalled, statusCode, responseBody };
};

test("Cloud accepts the shared secret without device credentials", () => {
  try {
    delete process.env.LOCAL_CLOUD_SHARED_SECRET;
    const unconfigured = invokeMiddleware(validSecret);
    assert.equal(unconfigured.statusCode, 503);
    assert.equal(
      unconfigured.responseBody.code,
      "LOCAL_CLOUD_SECRET_NOT_CONFIGURED"
    );

    process.env.LOCAL_CLOUD_SHARED_SECRET = "too-short";
    const invalidConfiguration = invokeMiddleware("too-short");
    assert.equal(invalidConfiguration.statusCode, 503);
    assert.equal(invalidConfiguration.nextCalled, false);

    process.env.LOCAL_CLOUD_SHARED_SECRET = validSecret;
    const missing = invokeMiddleware(undefined);
    assert.equal(missing.statusCode, 401);
    assert.equal(missing.nextCalled, false);

    const incorrect = invokeMiddleware(`${validSecret}-wrong`);
    assert.equal(incorrect.statusCode, 401);
    assert.equal(incorrect.nextCalled, false);

    const accepted = invokeMiddleware(validSecret);
    assert.equal(accepted.statusCode, 200);
    assert.equal(accepted.nextCalled, true);
  } finally {
    if (originalSecret === undefined) {
      delete process.env.LOCAL_CLOUD_SHARED_SECRET;
    } else {
      process.env.LOCAL_CLOUD_SHARED_SECRET = originalSecret;
    }
  }
});
