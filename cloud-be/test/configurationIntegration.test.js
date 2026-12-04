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
    } = require("../dist/cloud-be/src/services/configurationService");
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
    };
    const release = await publishConfigurationRelease(
      principal,
      branchId,
      configuration
    );
    assert.equal(release.version, 1);
    assert.deepEqual(release.configuration, configuration);

    const privateKey = Buffer.from(
      process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64,
      "base64"
    ).toString("utf8");
    const publicKey = createPublicKey(privateKey);
    const signedMetadata = canonicalJson({
      releaseId: release.releaseId,
      organizationId,
      branchId,
      version: release.version,
      schemaVersion: 1,
      publishedAt: release.publishedAt,
      payloadSha256: release.payloadSha256,
    });
    assert.equal(
      verify(
        "RSA-SHA256",
        Buffer.from(signedMetadata),
        publicKey,
        Buffer.from(release.signature, "base64url")
      ),
      true
    );

    const latest = await getLatestConfigurationRelease(principal, branchId);
    assert.deepEqual(latest, release);
    assert.equal(await getLatestConfigurationRelease(principal, otherBranchId), null);
    const forDevice = await getConfigurationForSyncNode(syncNodeId);
    assert.equal(forDevice.release.releaseId, release.releaseId);
    await acknowledgeConfigurationRelease(
      syncNodeId,
      release.releaseId,
      release.payloadSha256
    );
    await acknowledgeConfigurationRelease(
      syncNodeId,
      release.releaseId,
      release.payloadSha256
    );
    await assert.rejects(
      acknowledgeConfigurationRelease(
        syncNodeId,
        release.releaseId,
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
      [release.releaseId]
    );
    assert.equal(ackCount.rows[0].count, 1);
  } finally {
    if (testPrisma) await testPrisma.$disconnect();
    if (migrationPool) await migrationPool.end();
    if (schemaCreated) await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await adminPool.end();
    delete process.env.PGSCHEMA;
    delete process.env.PGOPTIONS;
  }
});
