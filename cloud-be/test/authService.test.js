const assert = require("node:assert/strict");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");

const {
  createUser,
  issueCloudSession,
} = require("../dist/cloud-be/src/services/authService");

test("Cloud account creation accepts employee and admin roles but requires a valid initial password", async () => {
  const principal = {
    id: "1",
    globalUserId: "2a5a58e0-7a41-4b6f-9fbe-06b625830b0e",
    name: "Test Administrator",
    email: "admin@example.invalid",
    role: "admin",
    authEpoch: 0,
    isActive: true,
  };
  const baseInput = {
    name: "Test Employee",
    email: "employee@example.invalid",
    role: "employee",
    permissions: ["relay:control"],
  };

  for (const password of ["too-short", "x".repeat(129)]) {
    await assert.rejects(
      createUser(principal, { ...baseInput, password }),
      (error) => error?.code === "INVALID_PASSWORD"
    );
  }

  await assert.rejects(
    createUser(principal, {
      ...baseInput,
      role: "admin",
      password: "too-short",
    }),
    (error) => error?.code === "INVALID_PASSWORD"
  );
});

test("Cloud sessions are signed for the Cloud frontend with a bounded lifetime", () => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = "test-only-cloud-session-secret-with-at-least-32-bytes";
  process.env.JWT_SECRET = secret;

  try {
    const token = issueCloudSession({
      id: 42n,
      globalUserId: "2a5a58e0-7a41-4b6f-9fbe-06b625830b0e",
      organizationId: "9ee8d285-feb5-4a2d-b1ab-f49fb957a66a",
      name: "Test Administrator",
      email: "admin@example.invalid",
      passwordHash: null,
      role: "admin",
      isActive: true,
      authEpoch: 7n,
      sessionEpoch: 3n,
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
