const assert = require("node:assert/strict");
const {
  randomUUID,
  randomBytes,
  createCipheriv,
  generateKeyPairSync,
  sign,
} = require("node:crypto");
const { Pool } = require("pg");
const { test } = require("node:test");
const { canonicalJson } = require("../dist/shared/utils/canonicalJson");

const expectedDatabase = "api_relay_local_auth_test";
if (process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Local configuration tests outside ${expectedDatabase}.`,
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

test("Local configuration applies atomically without changing active billing snapshots", async () => {
  const sharedSecret = "test-only-sync-secret-with-at-least-32-bytes";
  process.env.LOCAL_CLOUD_SHARED_SECRET = sharedSecret;
  const adminPool = makePool();
  const schema = `config_${randomUUID().replace(/-/g, "")}`;
  const originalFetch = global.fetch;
  const envKeys = [
    "CLOUD_API_URL",
    "CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64",
    "LOCAL_DEVICE_ENCRYPTION_KEY",
    "PGSCHEMA",
    "PGOPTIONS",
  ];
  const originalEnvironment = Object.fromEntries(
    envKeys.map((key) => [key, process.env[key]]),
  );
  let migrationPool;
  let testPrisma;
  let schemaCreated = false;
  try {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    await adminPool.query(
      `GRANT USAGE, CREATE ON SCHEMA ${schema} TO api_relay_app`,
    );
    process.env.PGSCHEMA = schema;
    process.env.PGOPTIONS = `-c search_path=${schema},public`;
    require("./helpers/deployPrismaTestSchema").deployPrismaTestSchema(
      expectedDatabase,
      schema,
    );
    const pool = makePool();
    ({ prisma: testPrisma } = require("../dist/local-be/src/db/prisma"));
    const {
      initializeDatabase,
    } = require("../dist/local-be/src/db/initializeDatabase");
    const {
      getActiveConfiguration,
      verifyConfigurationRelease,
    } = require("../dist/local-be/src/services/configurationSync");
    migrationPool = pool;
    await initializeDatabase();

    const organizationId = randomUUID();
    const branchId = randomUUID();
    const deviceId = randomUUID();
    const syncNodeId = randomUUID();
    const sessionId = randomUUID();
    await pool.query(
      "INSERT INTO organizations (id, name) VALUES ($1, 'Config test organization')",
      [organizationId],
    );
    await pool.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, 'local-config', 'Local config branch', 'Asia/Makassar')`,
      [branchId, organizationId],
    );
    await pool.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, 'Config test device', 'active')`,
      [deviceId, branchId],
    );
    await pool.query(
      `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
       VALUES ($1, $2, 'active', $3)`,
      [syncNodeId, branchId, deviceId],
    );
    await pool.query(
      `UPDATE local_installation
       SET organization_id = $1, branch_id = $2, device_id = $3,
           sync_node_id = $4, enrollment_status = 'active'
       WHERE id = 1`,
      [organizationId, branchId, deviceId, syncNodeId],
    );
    const devicePair = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const deviceEncryptionKey = randomBytes(32);
    const deviceIv = randomBytes(12);
    const deviceCipher = createCipheriv(
      "aes-256-gcm",
      deviceEncryptionKey,
      deviceIv,
    );
    const encryptedDeviceKey = Buffer.concat([
      deviceCipher.update(devicePair.privateKey, "utf8"),
      deviceCipher.final(),
    ]);
    const encryptedDevicePrivateKey = Buffer.concat([
      deviceIv,
      deviceCipher.getAuthTag(),
      encryptedDeviceKey,
    ]);
    await pool.query(
      `UPDATE local_installation
       SET device_private_key_ciphertext = $1 WHERE id = 1`,
      [encryptedDevicePrivateKey],
    );
    process.env.LOCAL_DEVICE_ENCRYPTION_KEY =
      deviceEncryptionKey.toString("base64");
    process.env.CLOUD_API_URL = "http://127.0.0.1:43129";
    const originalSnapshot = {
      pricingTiers: [{ from: "10:00", to: "22:00", price: 9000 }],
      promos: [],
    };
    await pool.query(
      `INSERT INTO billing_sessions (
         id, table_id, relay_number, location, status, cashier_name,
         customer_name, payment_type, payment_option, pricing_snapshot,
         billing_rule_snapshot, started_at
       ) VALUES ($1, 'config-test-table', 1, 'vip2', 'active', 'cashier',
                 'customer', 'tunai', 'now', $2, '{}', NOW())`,
      [sessionId, JSON.stringify(originalSnapshot)],
    );

    const pair = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64 = Buffer.from(
      pair.publicKey,
    ).toString("base64");
    const configuration = {
      pricingTiers: [{ from: "10:00", to: "22:00", price: 15000 }],
      promos: [],
    };
    const releaseId = randomUUID();
    const publishedAt = new Date().toISOString();
    const { createHash } = require("node:crypto");
    const payloadSha256 = createHash("sha256")
      .update(canonicalJson(configuration))
      .digest("hex");
    const metadata = {
      releaseId,
      organizationId,
      branchId,
      version: 1,
      schemaVersion: 1,
      publishedAt,
      payloadSha256,
    };
    let release = {
      ...metadata,
      signature: sign(
        "RSA-SHA256",
        Buffer.from(canonicalJson(metadata)),
        pair.privateKey,
      ).toString("base64url"),
      configuration,
    };
    const acknowledgments = [];
    const jwt = require("jsonwebtoken");
    global.fetch = async (input, init = {}) => {
      const url = String(input);
      assert.equal(init.headers?.["x-local-cloud-secret"], sharedSecret);
      const assertion = init.headers?.authorization?.replace(/^Bearer /, "");
      assert.ok(assertion);
      const claims = jwt.verify(assertion, devicePair.publicKey, {
        algorithms: ["RS256"],
        issuer: `sync-node:${syncNodeId}`,
        audience: "cloud-auth-sync",
      });
      assert.equal(claims.organizationId, organizationId);
      assert.equal(claims.branchId, branchId);
      assert.equal(claims.deviceId, deviceId);
      if (url.endsWith("/api/sync/configuration") && init.method !== "POST") {
        return Response.json({
          status: "success",
          data: { release },
        });
      }
      assert.equal(url, "http://127.0.0.1:43129/api/sync/configuration/ack");
      assert.equal(init.method, "POST");
      const acknowledgment = JSON.parse(init.body);
      assert.equal(acknowledgment.releaseId, release.releaseId);
      assert.equal(acknowledgment.payloadSha256, release.payloadSha256);
      acknowledgments.push(acknowledgment);
      return Response.json({
        status: "success",
        data: { acknowledged: true },
      });
    };
    const verified = verifyConfigurationRelease(release);
    const {
      synchronizeConfiguration,
    } = require("../dist/local-be/src/services/configurationSync");
    await synchronizeConfiguration();
    await synchronizeConfiguration();

    assert.equal(acknowledgments.length, 2);
    const active = await getActiveConfiguration();
    assert.equal(active.releaseId, releaseId);
    assert.equal(active.version, 1);
    assert.deepEqual(active.configuration, configuration);
    const unchangedSession = await pool.query(
      "SELECT pricing_snapshot FROM billing_sessions WHERE id = $1",
      [sessionId],
    );
    assert.deepEqual(
      unchangedSession.rows[0].pricing_snapshot,
      originalSnapshot,
    );
    await assert.rejects(
      Promise.resolve().then(() =>
        verifyConfigurationRelease({
          ...release,
          configuration: {
            pricingTiers: [{ from: "10:00", to: "22:00", price: 1 }],
            promos: [],
          },
        }),
      ),
      /payload digest does not match/,
    );

    const tablePricing = [{ from: "10:00", to: "22:00", price: 70000 }];
    const tableConfiguration = {
      ...configuration,
      tables: [
        {
          id: "local-table-1",
          name: "Meja 1",
          switch: 1,
          pricingTiers: tablePricing,
        },
        { id: "local-table-2", name: "Meja 2", switch: 2 },
      ],
    };
    const tableReleaseMetadata = {
      releaseId: randomUUID(),
      organizationId,
      branchId,
      version: 2,
      schemaVersion: 2,
      publishedAt: new Date().toISOString(),
      payloadSha256: createHash("sha256")
        .update(canonicalJson(tableConfiguration))
        .digest("hex"),
    };
    release = {
      ...tableReleaseMetadata,
      signature: sign(
        "RSA-SHA256",
        Buffer.from(canonicalJson(tableReleaseMetadata)),
        pair.privateKey,
      ).toString("base64url"),
      configuration: tableConfiguration,
    };
    assert.equal(verifyConfigurationRelease(release).schemaVersion, 2);
    await synchronizeConfiguration();
    const activeWithTablePricing = await getActiveConfiguration();
    assert.equal(activeWithTablePricing.version, 2);
    assert.deepEqual(
      activeWithTablePricing.configuration.tables[0].pricingTiers,
      tablePricing,
    );
    assert.deepEqual(
      activeWithTablePricing.configuration.tables[1].pricingTiers,
      undefined,
    );

    const invalidTableConfiguration = {
      ...tableConfiguration,
      tables: [
        { id: "local-table-1", name: "Meja 1", switch: 1 },
        { id: "local-table-2", name: "Meja 2", switch: 3 },
      ],
    };
    const invalidTableMetadata = {
      ...tableReleaseMetadata,
      releaseId: randomUUID(),
      version: 3,
      payloadSha256: createHash("sha256")
        .update(canonicalJson(invalidTableConfiguration))
        .digest("hex"),
    };
    const invalidTableRelease = {
      ...invalidTableMetadata,
      signature: sign(
        "RSA-SHA256",
        Buffer.from(canonicalJson(invalidTableMetadata)),
        pair.privateKey,
      ).toString("base64url"),
      configuration: invalidTableConfiguration,
    };
    assert.throws(
      () => verifyConfigurationRelease(invalidTableRelease),
      /unique and run sequentially/,
    );
  } finally {
    global.fetch = originalFetch;
    if (testPrisma) await testPrisma.$disconnect();
    if (migrationPool) await migrationPool.end();
    if (schemaCreated) await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await adminPool.end();
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
