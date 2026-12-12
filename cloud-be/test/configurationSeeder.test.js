const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  createSeededTables,
  seedInstallationTables,
} = require("../dist/cloud-be/src/services/configurationService");
const { prisma } = require("../dist/cloud-be/src/db/prisma");
const { RELAY_COUNT } = require("../dist/cloud-be/src/config/constants");

test("seeded table identities are stable, installation-scoped, and within the configured limit", () => {
  const installationId = "624179bd-f573-4f17-8b9b-3b678aedf2ca";
  const tables = createSeededTables(installationId);

  assert.equal(tables.length, RELAY_COUNT);
  assert.deepEqual(
    tables.map((table) => table.switch),
    Array.from({ length: RELAY_COUNT }, (_, index) => index + 1)
  );
  assert.deepEqual(tables, createSeededTables(installationId));
  assert.notEqual(
    tables[0].id,
    createSeededTables("4b72251b-0237-4cbc-8b5a-01214c243e7b")[0].id
  );
  assert.equal(new Set(tables.map((table) => table.id)).size, tables.length);
  assert.ok(
    tables.every((table) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        table.id
      )
    )
  );
});

test("installation bootstrap preserves configuration when seeded tables already match", async (t) => {
  const installationId = "624179bd-f573-4f17-8b9b-3b678aedf2ca";
  const releaseId = "1b746cc1-832f-4e84-9ed1-f2ba4b477da7";
  const publishedAt = new Date("2026-12-05T12:00:00.000Z");
  const pricingTiers = [{ from: "09:00", to: "17:00", price: 50000 }];
  const tablePricingTiers = [{ from: "17:00", to: "23:00", price: 70000 }];
  const tables = createSeededTables(installationId);
  tables[0].pricingTiers = tablePricingTiers;
  const configuration = {
    pricingTiers,
    promos: [
      {
        id: "promo-1",
        name: "Promo malam",
        totalHour: 2,
        price: 80000,
        createdAt: publishedAt.toISOString(),
        updatedAt: publishedAt.toISOString(),
      },
    ],
    tables,
  };
  const currentRelease = {
    releaseId,
    installationId,
    version: 3n,
    schemaVersion: 1,
    publishedAt,
    payloadSha256: Buffer.alloc(32, 1),
    signature: Buffer.alloc(0),
    payload: configuration,
  };

  const restore = (target, methodName, implementation) => {
    const descriptor = Object.getOwnPropertyDescriptor(target, methodName);
    target[methodName] = implementation;
    return () => Object.defineProperty(target, methodName, descriptor);
  };
  const restoreMethods = [
    restore(prisma.cloudInstallation, "upsert", async () => ({ installationId })),
    restore(prisma.configurationState, "findUnique", async () => ({
      release: currentRelease,
    })),
  ];
  t.after(() => {
    for (const restoreMethod of restoreMethods.reverse()) restoreMethod();
  });

  const result = await seedInstallationTables({
    id: "1",
    globalUserId: null,
    name: "Admin",
    email: "admin@example.invalid",
    role: "admin",
    authEpoch: 0,
    isActive: true,
  });

  assert.equal(result.changed, false);
  assert.equal(result.release.version, 3);
  assert.equal(result.release.signature, "");
  assert.deepEqual(result.release.configuration, configuration);
});
