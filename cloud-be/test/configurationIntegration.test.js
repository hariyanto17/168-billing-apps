const assert = require("node:assert/strict");
const { randomUUID, createPublicKey, verify } = require("node:crypto");
const { Pool } = require("pg");
const { test } = require("node:test");
const { canonicalJson } = require("../dist/shared/utils/canonicalJson");

const expectedDatabase = "api_relay_cloud_auth_test";
if (process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Cloud configuration tests outside ${expectedDatabase}.`
  );
}

const makePool = (options = {}) =>
  new Pool({
    host: process.env.PGHOST || "/tmp",
    port: Number(process.env.PGPORT) || 5432,
    database: expectedDatabase,
    user: process.env.PGUSER || process.env.USER || "postgres",
    password: process.env.PGPASSWORD || undefined,
    options: process.env.PGOPTIONS || undefined,
    ...options,
  });

test("Cloud configuration releases are signed, branch-scoped, immutable, and acknowledged", async () => {
  const adminPool = makePool();
  const schema = `config_${randomUUID().replace(/-/g, "")}`;
  let migrationPool;
  let testPrisma;
  let schemaCreated = false;
  try {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    await adminPool.query(`GRANT USAGE, CREATE ON SCHEMA ${schema} TO api_relay_app`);
    process.env.PGSCHEMA = schema;
    process.env.PGOPTIONS = `-c search_path=${schema},public`;
    require("./helpers/deployPrismaTestSchema").deployPrismaTestSchema(
      expectedDatabase,
      schema
    );
    const pool = makePool();
    ({ prisma: testPrisma } = require("../dist/cloud-be/src/db/prisma"));
    const { initializeDatabase } = require("../dist/cloud-be/src/db/initializeDatabase");
    const {
      acknowledgeConfigurationRelease,
      getConfigurationForSyncNode,
      getLatestConfigurationRelease,
      publishConfigurationRelease,
      seedBranchTables,
    } = require("../dist/cloud-be/src/services/configurationService");
    const { MAX_TABLE_COUNT } = require("../dist/cloud-be/src/config/constants");
    migrationPool = pool;
    await initializeDatabase();

    const organizationId = randomUUID();
    const branchId = randomUUID();
    const otherBranchId = randomUUID();
    const deviceId = randomUUID();
    const syncNodeId = randomUUID();
    const globalUserId = randomUUID();
    const email = `config-admin-${randomUUID()}@example.invalid`;
    await pool.query(
      "INSERT INTO organizations (id, name) VALUES ($1, 'Config test organization')",
      [organizationId]
    );
    await pool.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, 'config-a', 'Config branch A', 'Asia/Makassar'),
              ($3, $2, 'config-b', 'Config branch B', 'Asia/Makassar')`,
      [branchId, organizationId, otherBranchId]
    );
    await pool.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, 'Config test device', 'active')`,
      [deviceId, branchId]
    );
    await pool.query(
      `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
       VALUES ($1, $2, 'active', $3)`,
      [syncNodeId, branchId, deviceId]
    );
    await pool.query(
      `INSERT INTO app_users (
         global_user_id, organization_id, name, email, role, is_active
       ) VALUES ($1, $2, 'Config admin', $3, 'admin', TRUE)`,
      [globalUserId, organizationId, email]
    );

    const principal = {
      id: "1",
      globalUserId,
      organizationId,
      name: "Config admin",
      email,
      role: "admin",
      authEpoch: 0,
      isActive: true,
    };
    const configuration = {
      pricingTiers: [{ from: "10:00", to: "22:00", price: 12000 }],
      promos: [],
      tables: [{ id: "legacy-table-id", name: "Meja Lama", switch: 1 }],
    };
    const release = await publishConfigurationRelease(
      principal,
      branchId,
      configuration
    );
    assert.equal(release.version, 1);
    assert.deepEqual(release.configuration, configuration);

    const seeded = await seedBranchTables(principal, branchId);
    assert.equal(seeded.changed, true);
    assert.equal(seeded.release.version, 2);
    assert.equal(seeded.release.configuration.tables.length, MAX_TABLE_COUNT);
    assert.deepEqual(
      seeded.release.configuration.tables.map((table) => table.switch),
      Array.from({ length: MAX_TABLE_COUNT }, (_, index) => index + 1)
    );
    assert.notEqual(seeded.release.configuration.tables[0].id, "legacy-table-id");
    assert.match(
      seeded.release.configuration.tables[0].id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    assert.deepEqual(
      seeded.release.configuration.pricingTiers,
      configuration.pricingTiers
    );
    const seededAgain = await seedBranchTables(principal, branchId);
    assert.equal(seededAgain.changed, false);
    assert.equal(seededAgain.release.version, 2);
    assert.deepEqual(
      seededAgain.release.configuration.tables,
      seeded.release.configuration.tables
    );

    const privateKey = Buffer.from(
      process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64,
      "base64"
    ).toString("utf8");
    const publicKey = createPublicKey(privateKey);
    const signedMetadata = canonicalJson({
      releaseId: seeded.release.releaseId,
      organizationId,
      branchId,
      version: seeded.release.version,
      schemaVersion: 1,
      publishedAt: seeded.release.publishedAt,
      payloadSha256: seeded.release.payloadSha256,
    });
    assert.equal(
      verify(
        "RSA-SHA256",
        Buffer.from(signedMetadata),
        publicKey,
        Buffer.from(seeded.release.signature, "base64url")
      ),
      true
    );

    const latest = await getLatestConfigurationRelease(principal, branchId);
    assert.deepEqual(latest, seeded.release);
    assert.equal(await getLatestConfigurationRelease(principal, otherBranchId), null);
    const forDevice = await getConfigurationForSyncNode(syncNodeId);
    assert.equal(forDevice.release.releaseId, seeded.release.releaseId);
    await acknowledgeConfigurationRelease(
      syncNodeId,
      seeded.release.releaseId,
      seeded.release.payloadSha256
    );
    await acknowledgeConfigurationRelease(
      syncNodeId,
      seeded.release.releaseId,
      seeded.release.payloadSha256
    );
    await assert.rejects(
      acknowledgeConfigurationRelease(
        syncNodeId,
        seeded.release.releaseId,
        "0".repeat(64)
      ),
      { code: "CONFIGURATION_RELEASE_MISMATCH" }
    );

    await assert.rejects(
      pool.query(
        "UPDATE configuration_releases SET version = 2 WHERE release_id = $1",
        [release.releaseId]
      ),
      /Configuration releases are immutable/
    );
    const ackCount = await pool.query(
      "SELECT count(*)::integer AS count FROM branch_configuration_acks WHERE release_id = $1",
      [seeded.release.releaseId]
    );
    assert.equal(ackCount.rows[0].count, 1);

    const tablePricing = [{ from: "10:00", to: "22:00", price: 70000 }];
    const customized = await publishConfigurationRelease(
      principal,
      branchId,
      {
        ...seeded.release.configuration,
        tables: seeded.release.configuration.tables.map((table) =>
          table.switch === 1 ? { ...table, pricingTiers: tablePricing } : table
        ),
      }
    );
    assert.equal(customized.schemaVersion, 2);
    assert.deepEqual(
      customized.configuration.tables[0].pricingTiers,
      tablePricing
    );
    const latestCustomized = await getLatestConfigurationRelease(
      principal,
      branchId
    );
    assert.deepEqual(latestCustomized, customized);
    await assert.rejects(
      publishConfigurationRelease(principal, branchId, {
        ...customized.configuration,
        tables: customized.configuration.tables.map((table) =>
          table.switch === 1 ? { ...table, pricingTiers: [] } : table
        ),
      }),
      { code: "INVALID_CONFIGURATION" }
    );
  } finally {
    if (testPrisma) await testPrisma.$disconnect();
    if (migrationPool) await migrationPool.end();
    if (schemaCreated) await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await adminPool.end();
    delete process.env.PGSCHEMA;
    delete process.env.PGOPTIONS;
  }
});
