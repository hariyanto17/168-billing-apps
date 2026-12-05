const assert = require("node:assert/strict");
const {
  randomBytes,
  randomUUID,
  generateKeyPairSync,
  createCipheriv,
} = require("node:crypto");
const { createServer } = require("node:http");
const { Pool } = require("pg");
const { test } = require("node:test");

const expectedDatabase = "api_relay_local_auth_test";
if (process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Local sync worker tests outside ${expectedDatabase}.`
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

const json = (response, status, value) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(value));
};

test("Local sync worker retries a Cloud outage and retains acknowledged events", async () => {
  const sharedSecret = "test-only-sync-secret-with-at-least-32-bytes";
  process.env.LOCAL_CLOUD_SHARED_SECRET = sharedSecret;
  const adminPool = makePool();
  const schema = `worker_${randomUUID().replace(/-/g, "")}`;
  let migrationPool;
  let schemaCreated = false;
  let server;
  let acceptingEvents = false;
  const receivedEventIds = [];
  let eventId;
  let testPrisma;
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
    ({ prisma: testPrisma } = require("../dist/local-be/src/db/prisma"));
    const { initializeDatabase } = require("../dist/local-be/src/db/initializeDatabase");
    const { runSyncWorkerOnce } = require("../dist/local-be/src/services/syncWorker");
    migrationPool = pool;
    await initializeDatabase();

    const organizationId = randomUUID();
    const branchId = randomUUID();
    const deviceId = randomUUID();
    const syncNodeId = randomUUID();
    eventId = randomUUID();
    const encryptionKey = randomBytes(32);
    const deviceKeys = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    process.env.LOCAL_DEVICE_ENCRYPTION_KEY = encryptionKey.toString("base64");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
    const encryptedPrivateKey = Buffer.concat([
      iv,
      Buffer.alloc(0),
      cipher.update(deviceKeys.privateKey, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    const storedPrivateKey = Buffer.concat([
      encryptedPrivateKey.subarray(0, 12),
      authTag,
      encryptedPrivateKey.subarray(12),
    ]);

    await pool.query(
      "INSERT INTO organizations (id, name) VALUES ($1, 'Worker test organization')",
      [organizationId]
    );
    await pool.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, 'worker', 'Worker branch', 'Asia/Makassar')`,
      [branchId, organizationId]
    );
    await pool.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, 'Worker test device', 'active')`,
      [deviceId, branchId]
    );
    await pool.query(
      `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
       VALUES ($1, $2, 'active', $3)`,
      [syncNodeId, branchId, deviceId]
    );
    await pool.query(
      `UPDATE local_installation
       SET organization_id = $1, branch_id = $2, device_id = $3,
           sync_node_id = $4, enrollment_status = 'active',
           device_private_key_ciphertext = $5
       WHERE id = 1`,
      [organizationId, branchId, deviceId, syncNodeId, storedPrivateKey]
    );
    const sequence = await pool.query(
      "SELECT nextval('local_sync_event_sequence')::bigint AS value"
    );
    const event = {
      eventId,
      organizationId,
      branchId,
      deviceId,
      sequence: Number(sequence.rows[0].value),
      eventType: "transaction.completed",
      schemaVersion: 1,
      aggregateId: randomUUID(),
      aggregateVersion: 1,
      occurredAt: new Date().toISOString(),
      payload: { transaction: { id: randomUUID() } },
    };
    event.payload.transaction.id = event.aggregateId;
    await pool.query(
      `INSERT INTO transaction_outbox (
         event_id, sequence, event_type, schema_version, aggregate_id,
         aggregate_version, occurred_at, payload
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        eventId,
        event.sequence,
        event.eventType,
        event.schemaVersion,
        event.aggregateId,
        event.aggregateVersion,
        event.occurredAt,
        JSON.stringify(event),
      ]
    );

    server = createServer(async (request, response) => {
      if (request.method === "GET" && request.url === "/api/sync/configuration") {
        json(response, 200, {
          status: "success",
          message: "No configuration published.",
          data: { release: null },
          meta: {},
        });
        return;
      }
      if (request.method === "POST" && request.url === "/api/sync/events") {
        assert.equal(
          request.headers["x-local-cloud-secret"],
          sharedSecret
        );
        let body = "";
        for await (const chunk of request) body += chunk;
        const parsed = JSON.parse(body);
        const eventIds = parsed.events.map((item) => item.eventId);
        receivedEventIds.push(...eventIds);
        if (!acceptingEvents) {
          json(response, 503, {
            status: "error",
            code: "CLOUD_UNAVAILABLE",
            message: "Temporary test outage.",
            data: null,
            meta: {},
          });
          return;
        }
        json(response, 200, {
          status: "success",
          message: "Accepted.",
          data: { acknowledged: eventIds },
          meta: {},
        });
        return;
      }
      json(response, 404, { status: "error", data: null });
    });
    await new Promise((resolve, reject) => {
      server.listen(0, "127.0.0.1", resolve);
      server.once("error", reject);
    });
    process.env.CLOUD_API_URL = `http://127.0.0.1:${server.address().port}`;

    await testPrisma.transactionOutbox.update({
      where: { eventId },
      data: { nextAttemptAt: new Date(Date.now() - 1_000) },
    });
    const pendingEvent = await testPrisma.transactionOutbox.findUnique({
      where: { eventId },
      select: { syncStatus: true, nextAttemptAt: true },
    });
    assert.ok(pendingEvent);
    assert.equal(pendingEvent.syncStatus, "pending");
    assert.ok(pendingEvent.nextAttemptAt <= new Date());
    await runSyncWorkerOnce();
    let outbox = await pool.query(
      "SELECT sync_status, attempt_count, last_error_code FROM transaction_outbox WHERE event_id = $1",
      [eventId]
    );
    assert.equal(outbox.rows[0].sync_status, "pending");
    assert.equal(
      outbox.rows[0].attempt_count,
      1,
      JSON.stringify({ outbox: outbox.rows[0], receivedEventIds })
    );
    assert.equal(outbox.rows[0].last_error_code, "CLOUD_UNAVAILABLE");

    await testPrisma.transactionOutbox.update({
      where: { eventId },
      data: { nextAttemptAt: new Date(Date.now() - 1_000) },
    });
    acceptingEvents = true;
    await runSyncWorkerOnce();
    outbox = await pool.query(
      "SELECT sync_status, acknowledged_at FROM transaction_outbox WHERE event_id = $1",
      [eventId]
    );
    assert.equal(outbox.rows[0].sync_status, "acknowledged");
    assert.ok(outbox.rows[0].acknowledged_at);
    assert.deepEqual(receivedEventIds, [eventId, eventId]);
    const retained = await pool.query(
      "SELECT count(*)::integer AS count FROM transaction_outbox WHERE event_id = $1",
      [eventId]
    );
    assert.equal(retained.rows[0].count, 1);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (testPrisma) await testPrisma.$disconnect();
    if (migrationPool) {
      await migrationPool.query("UPDATE local_installation SET organization_id = NULL, branch_id = NULL, device_id = NULL, sync_node_id = NULL, enrollment_status = 'unregistered', device_private_key_ciphertext = NULL WHERE id = 1");
      if (eventId) {
        await migrationPool.query("DELETE FROM transaction_outbox WHERE event_id = $1", [
          eventId,
        ]);
      }
      await migrationPool.end();
    }
    if (schemaCreated) await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await adminPool.end();
    delete process.env.PGOPTIONS;
    delete process.env.LOCAL_DEVICE_ENCRYPTION_KEY;
    delete process.env.CLOUD_API_URL;
  }
});
