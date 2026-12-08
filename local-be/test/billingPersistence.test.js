const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");

const { initializeDatabase } = require("../dist/local-be/src/db/initializeDatabase");
const { createDatabasePool } = require("./helpers/databasePool");
const pool = createDatabasePool();
const {
  activateBillingSession,
  completeBillingSession,
  prepareBillingSession,
  transferBillingSession,
} = require("../dist/local-be/src/services/billingPersistence");
const { resetRelay, updateRelayState } = require("../dist/local-be/src/services/relayState");

const databaseName = process.env.PGDATABASE || "api_relay_auth";
const skip = /^api_relay_.*_test(?:_.*)?$/.test(databaseName)
  ? false
  : "Set PGDATABASE to an isolated api_relay_*_test database.";

test("migrations, pricing revisions, transfers, and finalization are durable", {
  skip,
}, async () => {
  const sessionId = randomUUID();
  const tableId = `persistence-test-${sessionId}`;
  const destinationTableId = `persistence-test-destination-${sessionId}`;
  const startedAt = new Date(Date.UTC(2025, 0, 1, 10));
  const relay = {
    billingSessionId: sessionId,
    cashierName: "persistence-test",
    customerName: "persistence-test",
    endTime: new Date(startedAt.getTime() + 60 * 60 * 1000),
    location: "vip2",
    on: true,
    paymentOption: "now",
    paymentType: "tunai",
    pricingTiers: [{ from: "00:00", to: "23:59", price: 12000 }],
    promos: [],
    relay: 8,
    selectedPromoId: null,
    startTime: startedAt,
    tableId,
    timer: null,
  };
  let migrationsReady = false;

  try {
    await initializeDatabase();
    await initializeDatabase();
    migrationsReady = true;

    updateRelayState(tableId, relay);
    await prepareBillingSession(relay);
    await activateBillingSession(relay);
    await activateBillingSession({
      ...relay,
      pricingTiers: [{ from: "00:00", to: "23:59", price: 99000 }],
    });
    const prepaidTransaction = await pool.query(
      `SELECT total_amount, payment_status
       FROM transactions WHERE billing_session_id = $1`,
      [sessionId]
    );
    const prepaidPayment = await pool.query(
      `SELECT amount FROM payments
       WHERE transaction_id = (
         SELECT id FROM transactions WHERE billing_session_id = $1
       )`,
      [sessionId]
    );
    assert.equal(prepaidTransaction.rowCount, 1);
    assert.equal(Number(prepaidTransaction.rows[0].total_amount), 12000);
    assert.equal(prepaidTransaction.rows[0].payment_status, "paid");
    assert.equal(prepaidPayment.rowCount, 1);
    assert.equal(Number(prepaidPayment.rows[0].amount), 12000);
    const extendedRelay = {
      ...relay,
      pricingTiers: [{ from: "00:00", to: "23:59", price: 18000 }],
    };
    await activateBillingSession(extendedRelay, true);
    const destinationRelay = {
      ...extendedRelay,
      relay: 7,
      pricingTiers: [{ from: "00:00", to: "23:59", price: 99000 }],
      tableId: destinationTableId,
    };
    await transferBillingSession(tableId, destinationRelay);
    resetRelay(tableId);
    updateRelayState(destinationTableId, destinationRelay);
    await completeBillingSession(
      destinationTableId,
      new Date(startedAt.getTime() + 15 * 60 * 1000)
    );

    const transaction = await pool.query(
      `SELECT total_amount, payment_status, table_id, relay_number
       FROM transactions WHERE billing_session_id = $1`,
      [sessionId]
    );
    const payments = await pool.query(
      `SELECT payment_type, amount
       FROM payments
       WHERE transaction_id = (
         SELECT id FROM transactions WHERE billing_session_id = $1
       )`,
      [sessionId]
    );
    const pricingRevisions = await pool.query(
      `SELECT revision, reason, pricing_snapshot
       FROM billing_session_pricing_revisions
       WHERE billing_session_id = $1
       ORDER BY revision`,
      [sessionId]
    );
    const outbox = await pool.query(
      `SELECT sync_status, last_error_code
       FROM transaction_outbox WHERE aggregate_id = (
         SELECT id FROM transactions WHERE billing_session_id = $1
       )`,
      [sessionId]
    );

    assert.equal(transaction.rowCount, 1);
    assert.equal(Number(transaction.rows[0].total_amount), 18000);
    assert.equal(transaction.rows[0].payment_status, "paid");
    assert.equal(transaction.rows[0].table_id, destinationTableId);
    assert.equal(transaction.rows[0].relay_number, 7);
    assert.equal(payments.rowCount, 1);
    assert.equal(payments.rows[0].payment_type, "tunai");
    assert.equal(Number(payments.rows[0].amount), 18000);
    assert.equal(pricingRevisions.rowCount, 2);
    assert.equal(pricingRevisions.rows[0].reason, "session_start");
    assert.equal(
      pricingRevisions.rows[0].pricing_snapshot.pricingTiers[0].price,
      12000
    );
    assert.equal(pricingRevisions.rows[1].reason, "extension");
    assert.equal(
      pricingRevisions.rows[1].pricing_snapshot.pricingTiers[0].price,
      18000
    );
    assert.equal(outbox.rowCount, 1);
    assert.equal(outbox.rows[0].sync_status, "blocked");
    assert.equal(outbox.rows[0].last_error_code, "IDENTITY_MISSING");
  } finally {
    try {
      if (migrationsReady) {
        await pool.query(
          `DELETE FROM transaction_outbox
           WHERE aggregate_id IN (
             SELECT id FROM transactions WHERE billing_session_id = $1
           )`,
          [sessionId]
        );
        await pool.query(
          `DELETE FROM payments
           WHERE transaction_id IN (
             SELECT id FROM transactions WHERE billing_session_id = $1
           )`,
          [sessionId]
        );
        await pool.query(
          "DELETE FROM transactions WHERE billing_session_id = $1",
          [sessionId]
        );
        await pool.query(
          "DELETE FROM relay_states WHERE table_id = ANY($1)",
          [[tableId, destinationTableId]]
        );
        await pool.query("DELETE FROM billing_sessions WHERE id = $1", [sessionId]);
      }
    } finally {
      resetRelay(tableId);
      resetRelay(destinationTableId);
      await pool.end();
    }
  }
});
