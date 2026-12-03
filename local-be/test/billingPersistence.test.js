const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");

const { initializeDatabase } = require("../dist/local-be/src/db/initializeDatabase");
const { pool } = require("../dist/local-be/src/db/pool");
const {
  activateBillingSession,
  completeBillingSession,
  prepareBillingSession,
  transferBillingSession,
} = require("../dist/local-be/src/services/billingPersistence");
const { resetRelay, updateRelayState } = require("../dist/local-be/src/services/relayState");

test("migrations are repeatable and relay sessions create durable transactions", async () => {
  const sessionId = randomUUID();
  const tableId = `persistence-test-${sessionId}`;
  const destinationTableId = `persistence-test-destination-${sessionId}`;
  const startedAt = new Date(Date.now() - 15 * 60 * 1000);
  const relay = {
    billingSessionId: sessionId,
    cashierName: "persistence-test",
    customerName: "persistence-test",
    endTime: null,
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
    const destinationRelay = {
      ...relay,
      relay: 7,
      tableId: destinationTableId,
    };
    await transferBillingSession(tableId, destinationRelay);
    resetRelay(tableId);
    updateRelayState(destinationTableId, destinationRelay);
    await completeBillingSession(destinationTableId);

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

    assert.equal(transaction.rowCount, 1);
    assert.equal(Number(transaction.rows[0].total_amount), 4000);
    assert.equal(transaction.rows[0].payment_status, "paid");
    assert.equal(transaction.rows[0].table_id, destinationTableId);
    assert.equal(transaction.rows[0].relay_number, 7);
    assert.equal(payments.rowCount, 1);
    assert.equal(payments.rows[0].payment_type, "tunai");
    assert.equal(Number(payments.rows[0].amount), 4000);
  } finally {
    try {
      if (migrationsReady) {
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
