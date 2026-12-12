const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { canonicalJson } = require("../dist/shared/utils/canonicalJson");
const { prisma } = require("../dist/cloud-be/src/db/prisma");
const {
  publishConfigurationRelease,
} = require("../dist/cloud-be/src/services/configurationService");

test("Cloud configuration releases persist a payload digest without a configuration signing key", async (t) => {
  const installationId = randomUUID();
  const previousSigningKey = process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64;
  delete process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64;

  const createdReleases = [];
  let lockCount = 0;
  const transaction = {
    cloudInstallation: {
      upsert: async () => ({ installationId }),
    },
    $queryRaw: async () => {
      lockCount += 1;
      return lockCount === 1
        ? [{ installation_id: installationId }]
        : [];
    },
    configurationState: {
      upsert: async () => ({}),
      findUniqueOrThrow: async () => ({ latestVersion: 0n }),
      update: async () => ({}),
    },
    configurationRelease: {
      create: async ({ data }) => {
        createdReleases.push(data);
        return data;
      },
    },
  };
  const transactionDescriptor = Object.getOwnPropertyDescriptor(
    prisma,
    "$transaction"
  );
  prisma.$transaction = async (callback) => callback(transaction);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionDescriptor);
    if (previousSigningKey === undefined) {
      delete process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64;
    } else {
      process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64 = previousSigningKey;
    }
  });

  const configuration = {
    pricingTiers: [{ from: "10:00", to: "22:00", price: 18000 }],
    promos: [],
    tables: [
      {
        id: randomUUID(),
        name: "Meja 1",
        switch: 1,
        pricingTiers: [{ from: "10:00", to: "22:00", price: 20000 }],
      },
    ],
  };
  const release = await publishConfigurationRelease(
    {
      id: "1",
      globalUserId: null,
      name: "Test Administrator",
      email: "admin@example.invalid",
      role: "admin",
      authEpoch: 0,
      isActive: true,
    },
    configuration
  );

  const expectedDigest = createHash("sha256")
    .update(canonicalJson(configuration))
    .digest("hex");
  assert.equal(release.signature, "");
  assert.equal(release.payloadSha256, expectedDigest);
  assert.equal(release.schemaVersion, 2);
  assert.equal(createdReleases.length, 1);
  assert.equal(createdReleases[0].signature.byteLength, 0);
  assert.equal(Buffer.from(createdReleases[0].payloadSha256).toString("hex"), expectedDigest);
});
