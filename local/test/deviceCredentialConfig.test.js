const assert = require("node:assert/strict");
const { generateKeyPairSync } = require("node:crypto");
const { test } = require("node:test");

process.env.PGHOST ||= "127.0.0.1";
process.env.PGDATABASE ||= "device_auth_test";
process.env.PGUSER ||= "device_auth_test";

const { validateAuthConfig } = require("../dist/local/src/services/authService");

const envNames = [
  "LOCAL_JWT_SECRET",
  "CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64",
  "LOCAL_CLOUD_SHARED_SECRET",
  "LOCAL_DEVICE_PROVISIONING_SECRET",
];
const originalEnvironment = Object.fromEntries(
  envNames.map((name) => [name, process.env[name]]),
);

test("Local auth configuration no longer requires a shared Cloud secret", () => {
  try {
    const pair = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    process.env.LOCAL_JWT_SECRET =
      "test-only-local-jwt-secret-at-least-32-bytes";
    process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64 = Buffer.from(
      pair.publicKey,
    ).toString("base64");
    delete process.env.LOCAL_CLOUD_SHARED_SECRET;
    delete process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
    assert.doesNotThrow(validateAuthConfig);
  } finally {
    for (const name of envNames) {
      if (originalEnvironment[name] === undefined) delete process.env[name];
      else process.env[name] = originalEnvironment[name];
    }
  }
});

test("Local automatic provisioning secret must meet the minimum length", () => {
  try {
    const pair = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    process.env.LOCAL_JWT_SECRET =
      "test-only-local-jwt-secret-at-least-32-bytes";
    process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64 = Buffer.from(
      pair.publicKey,
    ).toString("base64");
    process.env.LOCAL_DEVICE_PROVISIONING_SECRET = "too-short";
    assert.throws(
      validateAuthConfig,
      (error) => error?.code === "AUTH_CONFIGURATION_INVALID",
    );
    process.env.LOCAL_DEVICE_PROVISIONING_SECRET =
      "test-only-device-provisioning-secret-at-least-32-bytes";
    assert.doesNotThrow(validateAuthConfig);
  } finally {
    for (const name of envNames) {
      if (originalEnvironment[name] === undefined) delete process.env[name];
      else process.env[name] = originalEnvironment[name];
    }
  }
});
