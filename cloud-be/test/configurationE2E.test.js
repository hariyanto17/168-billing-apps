const assert = require("node:assert/strict");
const {
  randomUUID,
  randomBytes,
  createCipheriv,
  generateKeyPairSync,
} = require("node:crypto");
const express = require("express");
const { Pool } = require("pg");
const { test } = require("node:test");

const cloudDatabase = "api_relay_cloud_auth_test";
const localDatabase = "api_relay_local_auth_test";
const runIntegration = process.env.RUN_CONFIGURATION_E2E_TESTS === "1";
if (runIntegration && process.env.PGDATABASE !== cloudDatabase) {
  throw new Error(
    `Refusing configuration end-to-end tests outside ${cloudDatabase}.`
  );
}

const integrationOptions = runIntegration
  ? {}
  : {
      skip:
        "Set RUN_CONFIGURATION_E2E_TESTS=1 with the isolated Local and Cloud test databases.",
    };

const makePool = (database) =>
  new Pool({
    host: process.env.PGHOST || "/tmp",
    port: Number(process.env.PGPORT) || 5432,
    database,
    user: process.env.PGUSER || process.env.USER || "postgres",
    password: process.env.PGPASSWORD || undefined,
    options: process.env.PGOPTIONS || undefined,
  });

test(
  "Cloud release downloads, activates locally, and is acknowledged by Cloud",
  integrationOptions,
  async () => {
    const cloudSchema = `config_e2e_${randomUUID().replace(/-/g, "")}`;
    const localSchema = `config_e2e_${randomUUID().replace(/-/g, "")}`;
    const cloudAdminPool = makePool(cloudDatabase);
    const localAdminPool = makePool(localDatabase);
    const envKeys = [
      "PGDATABASE",
      "PGSCHEMA",
      "PGOPTIONS",
      "CLOUD_API_URL",
      "CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64",
      "CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64",
      "LOCAL_DEVICE_ENCRYPTION_KEY",
    ];
    const originalEnvironment = Object.fromEntries(
      envKeys.map((key) => [key, process.env[key]])
    );
    let cloudPool;
    let localPool;
    let localPrisma;
    let cloudPrisma;
    let server;
    let cloudSchemaCreated = false;
    let localSchemaCreated = false;
    const originalFetch = global.fetch;

    try {
      await cloudAdminPool.query(`CREATE SCHEMA ${cloudSchema}`);
      cloudSchemaCreated = true;
      await cloudAdminPool.query(
        `GRANT USAGE, CREATE ON SCHEMA ${cloudSchema} TO api_relay_app`
      );
      process.env.PGDATABASE = cloudDatabase;
      process.env.PGSCHEMA = cloudSchema;
      process.env.PGOPTIONS = `-c search_path=${cloudSchema},public`;
      require("./helpers/deployPrismaTestSchema").deployPrismaTestSchema(
        cloudDatabase,
        cloudSchema
      );

      const cloudPair = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
      process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64 = Buffer.from(
        cloudPair.privateKey
      ).toString("base64");
      process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64 = Buffer.from(
        cloudPair.publicKey
      ).toString("base64");

      const cloudDatabasePool = makePool(cloudDatabase);
      ({ prisma: cloudPrisma } = require("../dist/cloud-be/src/db/prisma"));
      const {
        initializeDatabase: initializeCloudDatabase,
      } = require("../dist/cloud-be/src/db/initializeDatabase");
      const {
        publishConfigurationRelease,
      } = require("../dist/cloud-be/src/services/configurationService");
      const cloudAuthRoutes = require("../dist/cloud-be/src/routes/authRoutes").default;
      const cloudSyncRoutes = require("../dist/cloud-be/src/routes/syncRoutes").default;
      cloudPool = cloudDatabasePool;
      await initializeCloudDatabase();

      const organizationId = randomUUID();
      const branchId = randomUUID();
      const deviceId = randomUUID();
      const syncNodeId = randomUUID();
      const devicePair = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
      await cloudPool.query(
        "INSERT INTO organizations (id, name) VALUES ($1, 'Configuration E2E organization')",
        [organizationId]
      );
      await cloudPool.query(
        `INSERT INTO branches (id, organization_id, code, name, business_timezone)
         VALUES ($1, $2, 'config-e2e', 'Configuration E2E branch', 'Asia/Makassar')`,
        [branchId, organizationId]
      );
      await cloudPool.query(
        `INSERT INTO cashier_devices (id, branch_id, label, status)
         VALUES ($1, $2, 'Configuration E2E device', 'active')`,
        [deviceId, branchId]
      );
      await cloudPool.query(
        `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
         VALUES ($1, $2, 'active', $3)`,
        [syncNodeId, branchId, deviceId]
      );
      await cloudPool.query(
        `INSERT INTO sync_node_keys (id, sync_node_id, public_key_pem, status)
         VALUES ($1, $2, $3, 'active')`,
        [randomUUID(), syncNodeId, devicePair.publicKey]
      );
      const synchronizedUserId = randomUUID();
      await cloudPool.query(
        `INSERT INTO app_users (
           global_user_id, organization_id, name, email, role,
           is_active, activation_status
         ) VALUES (
           $1, $2, 'E2E cashier', $3, 'employee', TRUE, 'active'
         )`,
        [
          synchronizedUserId,
          organizationId,
          `configuration-e2e-${randomUUID()}@example.invalid`,
        ]
      );
      await cloudPool.query(
        `INSERT INTO user_branch_grants (
           organization_id, global_user_id, branch_id, role, permissions,
           revision, auth_epoch, valid_from, offline_valid_until
         ) VALUES (
           $1, $2, $3, 'employee', $4, 1, 0,
           NOW(), NOW() + INTERVAL '24 hours'
         )`,
        [
          organizationId,
          synchronizedUserId,
          branchId,
          JSON.stringify(["relay:control", "transaction:resolve"]),
        ]
      );

      const configuration = {
        pricingTiers: [{ from: "10:00", to: "22:00", price: 18000 }],
        promos: [],
      };
      const release = await publishConfigurationRelease(
        {
          id: "configuration-e2e",
          globalUserId: null,
          organizationId,
          name: "Configuration E2E",
          email: "configuration-e2e@example.invalid",
          role: "admin",
          authEpoch: 0,
          isActive: true,
        },
        branchId,
        configuration
      );

      await localAdminPool.query(`CREATE SCHEMA ${localSchema}`);
      localSchemaCreated = true;
      await localAdminPool.query(
        `GRANT USAGE, CREATE ON SCHEMA ${localSchema} TO api_relay_app`
      );
      process.env.PGDATABASE = localDatabase;
      process.env.PGSCHEMA = localSchema;
      process.env.PGOPTIONS = `-c search_path=${localSchema},public`;
      require("../../local-be/test/helpers/deployPrismaTestSchema").deployPrismaTestSchema(
        localDatabase,
        localSchema
      );

      const localDatabasePool = makePool(localDatabase);
      ({ prisma: localPrisma } = require("../../local-be/dist/local-be/src/db/prisma"));
      const {
        initializeDatabase: initializeLocalDatabase,
      } = require("../../local-be/dist/local-be/src/db/initializeDatabase");
      const {
        getActiveConfiguration,
        synchronizeConfiguration,
      } = require("../../local-be/dist/local-be/src/services/configurationSync");
      const {
        synchronizeAuthorization,
      } = require("../../local-be/dist/local-be/src/services/authService");
      localPool = localDatabasePool;
      await initializeLocalDatabase();

      const localEncryptionKey = randomBytes(32);
      const deviceIv = randomBytes(12);
      const deviceCipher = createCipheriv(
        "aes-256-gcm",
        localEncryptionKey,
        deviceIv
      );
      const encryptedDeviceKey = Buffer.concat([
        deviceCipher.update(devicePair.privateKey, "utf8"),
        deviceCipher.final(),
      ]);
      const devicePrivateKeyCiphertext = Buffer.concat([
        deviceIv,
        deviceCipher.getAuthTag(),
        encryptedDeviceKey,
      ]);
      process.env.LOCAL_DEVICE_ENCRYPTION_KEY =
        localEncryptionKey.toString("base64");
      await localPool.query(
        `INSERT INTO organizations (id, name)
         VALUES ($1, 'Configuration E2E organization')`,
        [organizationId]
      );
      await localPool.query(
        `INSERT INTO branches (id, organization_id, code, name, business_timezone)
         VALUES ($1, $2, 'config-e2e', 'Configuration E2E branch', 'Asia/Makassar')`,
        [branchId, organizationId]
      );
      await localPool.query(
        `INSERT INTO cashier_devices (id, branch_id, label, status)
         VALUES ($1, $2, 'Configuration E2E device', 'active')`,
        [deviceId, branchId]
      );
      await localPool.query(
        `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
         VALUES ($1, $2, 'active', $3)`,
        [syncNodeId, branchId, deviceId]
      );
      await localPool.query(
        `UPDATE local_installation
         SET organization_id = $1, branch_id = $2, device_id = $3,
             sync_node_id = $4, enrollment_status = 'active',
             device_private_key_ciphertext = $5
         WHERE id = 1`,
        [
          organizationId,
          branchId,
          deviceId,
          syncNodeId,
          devicePrivateKeyCiphertext,
        ]
      );
      const originalPricingSnapshot = {
        pricingTiers: [{ from: "10:00", to: "22:00", price: 9000 }],
        promos: [],
      };
      const activeSessionId = randomUUID();
      await localPool.query(
        `INSERT INTO billing_sessions (
           id, table_id, relay_number, location, status, cashier_name,
           customer_name, payment_type, payment_option, pricing_snapshot,
           billing_rule_snapshot, started_at, organization_id, branch_id,
           device_id
         ) VALUES (
           $1, 'configuration-e2e-active-session', 1, 'vip2', 'active',
           'E2E cashier', 'E2E customer', 'tunai', 'now', $2, '{}',
           NOW(), $3, $4, $5
         )`,
        [
          activeSessionId,
          JSON.stringify(originalPricingSnapshot),
          organizationId,
          branchId,
          deviceId,
        ]
      );
      const completedSessionId = randomUUID();
      const transactionId = randomUUID();
      const transactionTableId = `configuration-e2e-${randomUUID()}`;
      const { rows: transactionStartRows } = await localPool.query(
        "SELECT NOW() - INTERVAL '10 minutes' AS started_at"
      );
      const transactionStartedAt = transactionStartRows[0].started_at;
      const transactionPricingSnapshot = {
        pricingTiers: [{ from: "10:00", to: "22:00", price: 18000 }],
        promos: [],
      };
      const transactionBillingRule = { businessTimezone: "Asia/Makassar" };
      await localPool.query(
        `INSERT INTO billing_sessions (
           id, table_id, relay_number, location, status, cashier_name,
           customer_name, payment_type, payment_option, pricing_snapshot,
           billing_rule_snapshot, started_at, ended_at, organization_id,
           branch_id, device_id
         ) VALUES (
           $1, $2, 2, 'vip2', 'completed', 'E2E cashier', 'E2E customer',
           'tunai', 'now', $3, $4, $5, NOW(), $6, $7, $8
         )`,
        [
          completedSessionId,
          transactionTableId,
          JSON.stringify(transactionPricingSnapshot),
          JSON.stringify(transactionBillingRule),
          transactionStartedAt,
          organizationId,
          branchId,
          deviceId,
        ]
      );
      await localPool.query(
        `INSERT INTO transactions (
           id, billing_session_id, table_id, relay_number, location,
           cashier_name, customer_name, start_time, end_time,
           duration_seconds, payment_type, payment_option, payment_status,
           pricing_type, total_amount, pricing_snapshot,
           billing_rule_snapshot, organization_id, branch_id, device_id
         ) VALUES (
           $1, $2, $3, 2, 'vip2', 'E2E cashier', 'E2E customer',
           $4, NOW(), 600, 'tunai', 'now', 'paid', 'hourly', 12000,
           $5, $6, $7, $8, $9
         )`,
        [
          transactionId,
          completedSessionId,
          transactionTableId,
          transactionStartedAt,
          JSON.stringify(transactionPricingSnapshot),
          JSON.stringify(transactionBillingRule),
          organizationId,
          branchId,
          deviceId,
        ]
      );
      const {
        enqueueTransactionSnapshot,
      } = require("../../local-be/dist/local-be/src/services/transactionOutbox");
      await localPrisma.$transaction((client) =>
        enqueueTransactionSnapshot(client, transactionId)
      );

      const app = express();
      app.use(express.json());
      app.use("/api", cloudAuthRoutes);
      app.use("/api", cloudSyncRoutes);
      server = app.listen(0, "127.0.0.1");
      await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
      });
      process.env.CLOUD_API_URL =
        `http://127.0.0.1:${server.address().port}`;

      await synchronizeAuthorization();
      await synchronizeConfiguration();
      await synchronizeConfiguration();
      const { runSyncWorkerOnce } = require("../../local-be/dist/local-be/src/services/syncWorker");
      await runSyncWorkerOnce();

      const activeConfiguration = await getActiveConfiguration();
      assert.equal(activeConfiguration.releaseId, release.releaseId);
      assert.deepEqual(activeConfiguration.configuration, configuration);
      const retainedSession = await localPool.query(
        "SELECT pricing_snapshot FROM billing_sessions WHERE id = $1",
        [activeSessionId]
      );
      assert.deepEqual(
        retainedSession.rows[0].pricing_snapshot,
        originalPricingSnapshot
      );
      const localUser = await localPool.query(
        `SELECT is_active, role FROM app_users WHERE global_user_id = $1`,
        [synchronizedUserId]
      );
      assert.equal(localUser.rowCount, 1);
      assert.equal(localUser.rows[0].is_active, true);
      assert.equal(localUser.rows[0].role, "employee");
      const localGrant = await localPool.query(
        `SELECT permissions, is_active FROM user_branch_grants
         WHERE global_user_id = $1 AND branch_id = $2`,
        [synchronizedUserId, branchId]
      );
      assert.deepEqual(
        localGrant.rows[0].permissions,
        ["relay:control", "transaction:resolve"]
      );
      assert.equal(localGrant.rows[0].is_active, true);
      const acknowledgment = await cloudPool.query(
        `SELECT count(*)::integer AS count
         FROM branch_configuration_acks
         WHERE sync_node_id = $1 AND release_id = $2
           AND payload_sha256 = $3`,
        [syncNodeId, release.releaseId, Buffer.from(release.payloadSha256, "hex")]
      );
      assert.equal(acknowledgment.rows[0].count, 1);
      const localOutbox = await localPool.query(
        `SELECT sync_status, acknowledged_at
         FROM transaction_outbox WHERE aggregate_id = $1`,
        [transactionId]
      );
      assert.equal(localOutbox.rows[0].sync_status, "acknowledged");
      assert.ok(localOutbox.rows[0].acknowledged_at);
      const cloudTransaction = await cloudPool.query(
        `SELECT total_amount::float8 AS total_amount
         FROM cloud_transactions WHERE transaction_id = $1`,
        [transactionId]
      );
      assert.equal(cloudTransaction.rowCount, 1);
      assert.equal(cloudTransaction.rows[0].total_amount, 12000);
    } finally {
      global.fetch = originalFetch;
      if (server) await new Promise((resolve) => server.close(resolve));
      if (localPrisma) await localPrisma.$disconnect();
      if (cloudPrisma) await cloudPrisma.$disconnect();
      if (localPool) await localPool.end();
      if (cloudPool) await cloudPool.end();
      if (localSchemaCreated) {
        await localAdminPool.query(`DROP SCHEMA ${localSchema} CASCADE`);
      }
      if (cloudSchemaCreated) {
        await cloudAdminPool.query(`DROP SCHEMA ${cloudSchema} CASCADE`);
      }
      await localAdminPool.end();
      await cloudAdminPool.end();
      for (const [key, value] of Object.entries(originalEnvironment)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }
);
