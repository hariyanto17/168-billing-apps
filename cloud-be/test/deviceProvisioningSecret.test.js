const assert = require("node:assert/strict");
const { randomUUID, generateKeyPairSync } = require("node:crypto");
const { createServer } = require("node:http");
const express = require("express");
const { test } = require("node:test");

const authRoutes = require("../dist/cloud-be/src/routes/authRoutes").default;
const { prisma } = require("../dist/cloud-be/src/db/prisma");
const {
  provisionDeviceWithSecret,
} = require("../dist/cloud-be/src/services/authService");

const startServer = async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", authRoutes);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    server,
    url: `http://127.0.0.1:${address.port}/api/auth/devices/provision`,
  };
};

test("Cloud auto-provisioning rejects missing and invalid bootstrap secrets", async (t) => {
  const originalSecret = process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
  const secret = "test-only-device-provisioning-secret-at-least-32-bytes";
  process.env.LOCAL_DEVICE_PROVISIONING_SECRET = secret;
  const { server, url } = await startServer();
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    if (originalSecret === undefined) {
      delete process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
    } else {
      process.env.LOCAL_DEVICE_PROVISIONING_SECRET = originalSecret;
    }
  });

  const keyPair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const body = {
    requestId: randomUUID(),
    publicKey: keyPair.publicKey,
    label: "Local test",
  };
  const invalidResponse = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-local-device-provisioning-secret": "incorrect",
    },
    body: JSON.stringify(body),
  });
  assert.equal(invalidResponse.status, 401);
  assert.equal((await invalidResponse.json()).code, "DEVICE_PROVISIONING_UNAUTHORIZED");

  delete process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
  const disabledResponse = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-local-device-provisioning-secret": secret,
    },
    body: JSON.stringify(body),
  });
  assert.equal(disabledResponse.status, 503);
  assert.equal((await disabledResponse.json()).code, "DEVICE_PROVISIONING_DISABLED");
});

test("Cloud auto-provisioning is idempotent for a retried device request", async (t) => {
  const originalSecret = process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
  const secret = "test-only-device-provisioning-secret-at-least-32-bytes";
  process.env.LOCAL_DEVICE_PROVISIONING_SECRET = secret;

  const installation = {
    installationId: randomUUID(),
    activeDeviceId: null,
    status: "unregistered",
  };
  let enrollment = null;
  let device = null;
  let deviceCreates = 0;
  let enrollmentInvalidations = 0;
  const tx = {
    cloudInstallation: {
      findUnique: async () => ({ ...installation }),
      update: async ({ data }) => Object.assign(installation, data),
    },
    deviceEnrollment: {
      updateMany: async () => {
        enrollmentInvalidations += 1;
        return { count: 0 };
      },
      findUnique: async ({ where }) =>
        where.enrollmentRequestId === enrollment?.enrollmentRequestId
          ? enrollment
          : null,
      create: async ({ data }) => {
        enrollment = data;
        return data;
      },
    },
    installationDevice: {
      create: async ({ data }) => {
        deviceCreates += 1;
        device = { ...data, installationId: installation.installationId };
        return device;
      },
      findUnique: async ({ where }) =>
        where.id === device?.id ? device : null,
    },
    installationDeviceKey: {
      create: async ({ data }) => data,
    },
    $queryRaw: async () => [],
  };
  const transactionDescriptor = Object.getOwnPropertyDescriptor(
    prisma,
    "$transaction",
  );
  prisma.$transaction = async (callback) => callback(tx);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionDescriptor);
    if (originalSecret === undefined) {
      delete process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
    } else {
      process.env.LOCAL_DEVICE_PROVISIONING_SECRET = originalSecret;
    }
  });

  const keyPair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const requestId = randomUUID();
  const first = await provisionDeviceWithSecret(
    secret,
    requestId,
    keyPair.publicKey,
    "Local test",
  );
  const retry = await provisionDeviceWithSecret(
    secret,
    requestId,
    keyPair.publicKey,
    "Local test",
  );

  assert.deepEqual(retry, first);
  assert.equal(deviceCreates, 1);
  assert.equal(enrollmentInvalidations, 1);
});
