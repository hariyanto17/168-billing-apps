const assert = require("node:assert/strict");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { prisma } = require("../dist/cloud-be/src/db/prisma");

const {
  createUser,
  authenticateUser,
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

  for (const password of ["12345", "x".repeat(129)]) {
    await assert.rejects(
      createUser(principal, { ...baseInput, password }),
      (error) => error?.code === "INVALID_PASSWORD"
    );
  }

  await assert.rejects(
    createUser(principal, {
      ...baseInput,
      role: "admin",
      password: "12345",
    }),
    (error) => error?.code === "INVALID_PASSWORD"
  );
});

test("Cloud login returns a signed session for the Cloud frontend with a bounded lifetime", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = "test-only-cloud-session-secret-with-at-least-32-bytes";
  const descriptor = Object.getOwnPropertyDescriptor(prisma.appUser, "findFirst");
  const password = "test-password";
  const passwordHash = await bcrypt.hash(password, 4);
  process.env.JWT_SECRET = secret;
  prisma.appUser.findFirst = async () => ({
    id: 42n,
    globalUserId: "2a5a58e0-7a41-4b6f-9fbe-06b625830b0e",
    name: "Test Administrator",
    email: "admin@example.invalid",
    passwordHash,
    role: "admin",
    isActive: true,
    authEpoch: 7n,
    sessionEpoch: 3n,
  });

  try {
    const result = await authenticateUser("admin@example.invalid", password);
    assert.ok(result);
    const claims = jwt.verify(result.token, secret, {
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
    Object.defineProperty(prisma.appUser, "findFirst", descriptor);
  }
});
