const assert = require("node:assert/strict");
const { randomUUID, generateKeyPairSync } = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const { test } = require("node:test");

const expectedDatabase = "api_relay_cloud_auth_test";
const runIntegration = process.env.RUN_SYNC_INTEGRATION_TESTS === "1";
if (runIntegration && process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Cloud sync integration tests outside ${expectedDatabase}.`
  );
}

const integrationOptions = runIntegration
  ? {}
  : {
      skip:
        "Set RUN_SYNC_INTEGRATION_TESTS=1 and PGDATABASE=api_relay_cloud_auth_test.",
    };

const { createDatabasePool } = require("./helpers/databasePool");
const pool = createDatabasePool();
const { initializeDatabase } = require("../dist/cloud-be/src/db/initializeDatabase");
const syncRoutes = require("../dist/cloud-be/src/routes/syncRoutes").default;
const sharedSecret = "test-only-sync-secret-with-at-least-32-bytes";

test("Cloud transaction ingestion is idempotent and reports remain organization-scoped", integrationOptions, async () => {
  await initializeDatabase();
  process.env.LOCAL_CLOUD_SHARED_SECRET = sharedSecret;

  const organizationId = randomUUID();
  const otherOrganizationId = randomUUID();
  const branchId = randomUUID();
  const otherBranchId = randomUUID();
  const otherOrganizationBranchId = randomUUID();
  const deviceId = randomUUID();
  const syncNodeId = randomUUID();
  const globalUserId = randomUUID();
  const eventId = randomUUID();
  const transactionId = randomUUID();
  const adminEmail = `sync-admin-${randomUUID()}@example.invalid`;
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  let server;

  try {
    await pool.query(
      `INSERT INTO organizations (id, name)
       VALUES ($1, 'Sync integration organization'),
              ($2, 'Sync integration other organization')`,
      [organizationId, otherOrganizationId]
    );
    await pool.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, 'sync-a', 'Sync branch A', 'Asia/Makassar'),
              ($3, $2, 'sync-b', 'Sync branch B', 'Asia/Makassar'),
              ($4, $5, 'sync-other', 'Other organization branch', 'Asia/Makassar')`,
      [
        branchId,
        organizationId,
        otherBranchId,
        otherOrganizationBranchId,
        otherOrganizationId,
      ]
    );
    await pool.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, 'Sync test device', 'active')`,
      [deviceId, branchId]
    );
    await pool.query(
      `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
       VALUES ($1, $2, 'active', $3)`,
      [syncNodeId, branchId, deviceId]
    );
    await pool.query(
      `INSERT INTO sync_node_keys (id, sync_node_id, public_key_pem, status)
       VALUES ($1, $2, $3, 'active')`,
      [randomUUID(), syncNodeId, publicKey]
    );
    const admin = await pool.query(
      `INSERT INTO app_users (
         global_user_id, organization_id, name, email, role, is_active
       ) VALUES ($1, $2, 'Sync report admin', $3, 'admin', TRUE)
       RETURNING id`,
      [globalUserId, organizationId, adminEmail]
    );

    const app = express();
    app.use(express.json());
    app.use("/api", syncRoutes);
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const transactionEnd = new Date();
    const event = {
      eventId,
      organizationId,
      branchId,
      deviceId,
      sequence: 1,
      eventType: "transaction.completed",
      schemaVersion: 1,
      aggregateId: transactionId,
      aggregateVersion: 1,
      occurredAt: transactionEnd.toISOString(),
      payload: {
        transaction: {
          id: transactionId,
          tableId: "test-table",
          relayNumber: 1,
          location: "vip2",
          cashierName: "Test cashier",
          customerName: "Test customer",
          startTime: new Date(transactionEnd.getTime() - 600_000).toISOString(),
          endTime: transactionEnd.toISOString(),
          durationSeconds: 600,
          paymentType: "tunai",
          paymentOption: "now",
          paymentStatus: "paid",
          pricingType: "hourly",
          promoId: null,
          totalAmount: 6000,
          pricingSnapshot: { pricingTiers: [], promos: [] },
          billingRuleSnapshot: { businessTimezone: "Asia/Makassar" },
          note: null,
          createdAt: transactionEnd.toISOString(),
          updatedAt: transactionEnd.toISOString(),
          payments: [],
        },
      },
    };
    const deviceToken = jwt.sign(
      { organizationId, branchId, deviceId },
      privateKey,
      {
        algorithm: "RS256",
        subject: syncNodeId,
        issuer: `sync-node:${syncNodeId}`,
        audience: "cloud-auth-sync",
        expiresIn: "2m",
      }
    );
    const postEvents = (events, token = deviceToken) =>
      fetch(`${baseUrl}/sync/events`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "x-local-cloud-secret": sharedSecret,
        },
        body: JSON.stringify({ events }),
      });

    const unauthenticated = await postEvents([event], "");
    assert.equal(unauthenticated.status, 401);
    const first = await postEvents([event]);
    assert.equal(first.status, 200, await first.clone().text());
    const firstBody = await first.json();
    assert.deepEqual(firstBody.data.acknowledged, [eventId]);

    const retry = await postEvents([event]);
    assert.equal(retry.status, 200);
    const retryBody = await retry.json();
    assert.deepEqual(retryBody.data.acknowledged, [eventId]);

    const changedRetry = {
      ...event,
      payload: {
        transaction: {
          ...event.payload.transaction,
          totalAmount: 9000,
        },
      },
    };
    const conflict = await postEvents([changedRetry]);
    assert.equal(conflict.status, 409);

    const misrouted = {
      ...event,
      eventId: randomUUID(),
      sequence: 2,
      branchId: otherOrganizationBranchId,
      aggregateId: randomUUID(),
      payload: {
        transaction: {
          ...event.payload.transaction,
          id: undefined,
        },
      },
    };
    misrouted.payload.transaction.id = misrouted.aggregateId;
    const branchMismatch = await postEvents([misrouted]);
    assert.equal(branchMismatch.status, 403);

    const transactionCount = await pool.query(
      "SELECT count(*)::integer AS count FROM cloud_transactions WHERE transaction_id = $1",
      [transactionId]
    );
    assert.equal(transactionCount.rows[0].count, 1);
    const savedEventCount = await pool.query(
      "SELECT count(*)::integer AS count FROM cloud_sync_events WHERE event_id = $1",
      [eventId]
    );
    assert.equal(savedEventCount.rows[0].count, 1);

    const session = jwt.sign(
      { authEpoch: 0, sessionEpoch: 0 },
      process.env.JWT_SECRET,
      {
        algorithm: "HS256",
        subject: String(admin.rows[0].id),
        issuer: "api-relay-cloud",
        audience: "cloud-fe",
        expiresIn: "5m",
      }
    );
    const from = new Date(transactionEnd.getTime() - 60_000).toISOString();
    const to = new Date(transactionEnd.getTime() + 60_000).toISOString();
    const report = await fetch(
      `${baseUrl}/reports/sales?branchId=${branchId}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { headers: { cookie: `cloud_session=${session}` } }
    );
    assert.equal(report.status, 200);
    const reportBody = await report.json();
    assert.equal(reportBody.data.transactions.length, 1);
    assert.equal(reportBody.data.summary.transactionCount, 1);
    assert.equal(Number(reportBody.data.summary.grossSales), 6000);

    const wrongOrganizationReport = await fetch(
      `${baseUrl}/reports/sales?branchId=${otherOrganizationBranchId}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { headers: { cookie: `cloud_session=${session}` } }
    );
    assert.equal(wrongOrganizationReport.status, 404);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.query("DELETE FROM cloud_transactions WHERE transaction_id = $1", [
      transactionId,
    ]);
    await pool.query("DELETE FROM cloud_sync_events WHERE event_id = $1", [
      eventId,
    ]);
    await pool.query("DELETE FROM sync_node_keys WHERE sync_node_id = $1", [
      syncNodeId,
    ]);
    await pool.query("DELETE FROM sync_nodes WHERE id = $1", [syncNodeId]);
    await pool.query("DELETE FROM cashier_devices WHERE id = $1", [deviceId]);
    await pool.query("DELETE FROM app_users WHERE global_user_id = $1", [
      globalUserId,
    ]);
    await pool.query(
      "DELETE FROM branches WHERE id = ANY($1::uuid[])",
      [[branchId, otherBranchId, otherOrganizationBranchId]]
    );
    await pool.query(
      "DELETE FROM organizations WHERE id = ANY($1::uuid[])",
      [[organizationId, otherOrganizationId]]
    );
    await pool.end();
  }
});
