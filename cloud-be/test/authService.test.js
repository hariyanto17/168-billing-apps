const assert = require("node:assert/strict");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");

const { issueCloudSession } = require("../dist/cloud-be/src/services/authService");

test("Cloud sessions are signed for the Cloud frontend with a bounded lifetime", () => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = "test-only-cloud-session-secret-with-at-least-32-bytes";
  process.env.JWT_SECRET = secret;

  try {
    const token = issueCloudSession({
      id: "42",
      global_user_id: "2a5a58e0-7a41-4b6f-9fbe-06b625830b0e",
      organization_id: "9ee8d285-feb5-4a2d-b1ab-f49fb957a66a",
      name: "Test Administrator",
      email: "admin@example.invalid",
      password_hash: null,
      role: "admin",
      is_active: true,
      auth_epoch: 7,
      session_epoch: 3,
    });
    const claims = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: "api-relay-cloud",
      audience: "cloud-fe",
    });

    assert.equal(claims.sub, "42");
    assert.equal(claims.authEpoch, 7);
    assert.equal(claims.sessionEpoch, 3);
    assert.ok(claims.exp - claims.iat <= 12 * 60 * 60);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});
