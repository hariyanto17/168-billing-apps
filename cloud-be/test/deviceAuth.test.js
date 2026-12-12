const assert = require("node:assert/strict");
const { generateKeyPairSync, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");
process.env.PGHOST ||= "127.0.0.1";
process.env.PGDATABASE ||= "device_auth_test";
process.env.PGUSER ||= "device_auth_test";
const {
  requireLocalDeviceAuth,
} = require("../dist/cloud-be/src/middleware/auth");
const { prisma } = require("../dist/cloud-be/src/db/prisma");

const invokeMiddleware = (authorization) =>
  new Promise((resolve) => {
  const request = {
    header: (name) =>
      name === "authorization" ? authorization : undefined,
  };
  const response = {
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      resolve({
        statusCode: this.statusCode,
        responseBody: body,
        nextCalled: false,
      });
      return this;
    },
  };
  requireLocalDeviceAuth(request, response, () => {
    resolve({
      statusCode: 200,
      responseBody: null,
      nextCalled: true,
      principal: request.localDevicePrincipal,
    });
  });
});

test("Cloud rejects missing and malformed Local device assertions", () => {
  return Promise.all([
    invokeMiddleware(undefined),
    invokeMiddleware("Bearer not-a-jwt"),
  ]).then(([missing, malformed]) => {
    assert.equal(missing.statusCode, 401);
    assert.equal(missing.responseBody.code, "DEVICE_AUTH_REQUIRED");
    assert.equal(missing.nextCalled, false);
    assert.equal(malformed.statusCode, 401);
    assert.equal(malformed.responseBody.code, "DEVICE_AUTH_INVALID");
    assert.equal(malformed.nextCalled, false);
  });
});

test("Cloud accepts only the active device's short-lived RSA assertion", async () => {
  const pair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const installationId = randomUUID();
  const deviceId = randomUUID();
  const device = {
    id: deviceId,
    installationId,
    status: "active",
    keys: [
      {
        publicKeyPem: pair.publicKey,
      },
    ],
  };
  const findDevice = prisma.installationDevice.findUnique;
  const findInstallation = prisma.cloudInstallation.findUnique;
  const updateDevice = prisma.installationDevice.update;
  const updateInstallation = prisma.cloudInstallation.update;
  prisma.installationDevice.findUnique = async () => device;
  prisma.cloudInstallation.findUnique = async () => ({
    installationId,
    status: "active",
    activeDeviceId: deviceId,
  });
  prisma.installationDevice.update = async () => ({});
  prisma.cloudInstallation.update = async () => ({});

  try {
    const token = jwt.sign(
      { installationId, deviceId },
      pair.privateKey,
      {
        algorithm: "RS256",
        subject: deviceId,
        issuer: `api-relay-local-device:${deviceId}`,
        audience: "api-relay-cloud-device",
        expiresIn: "60s",
        jwtid: randomUUID(),
      },
    );
    const accepted = await invokeMiddleware(`Bearer ${token}`);
    assert.equal(accepted.nextCalled, true);
    assert.deepEqual(accepted.principal, { installationId, deviceId });

    device.status = "revoked";
    const revoked = await invokeMiddleware(`Bearer ${token}`);
    assert.equal(revoked.statusCode, 401);
    assert.equal(revoked.responseBody.code, "DEVICE_REVOKED");
    assert.equal(revoked.nextCalled, false);
  } finally {
    prisma.installationDevice.findUnique = findDevice;
    prisma.cloudInstallation.findUnique = findInstallation;
    prisma.installationDevice.update = updateDevice;
    prisma.cloudInstallation.update = updateInstallation;
  }
});
