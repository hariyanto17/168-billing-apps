const assert = require("node:assert/strict");
const { test } = require("node:test");

const { prisma } = require("../dist/local/src/db/prisma");
const {
  isPermanentSyncFailure,
  requeueMissingProductEvents,
} = require("../dist/local/src/services/syncWorker");

test("sync sequence conflicts remain retryable after Cloud's sequence constraint is fixed", () => {
  assert.equal(isPermanentSyncFailure(409, "SYNC_SEQUENCE_CONFLICT"), false);
  assert.equal(isPermanentSyncFailure(409, "EVENT_ID_CONFLICT"), true);
  assert.equal(isPermanentSyncFailure(400, "INVALID_EVENT"), true);
  assert.equal(isPermanentSyncFailure(503, "SYNC_UNAVAILABLE"), false);
});

test("sync worker requeues only blocked product sales rejected as PRODUCT_NOT_FOUND", async (t) => {
  const rows = [
    {
      eventId: "product-recoverable",
      eventType: "product_sale.completed",
      syncStatus: "blocked",
      lastErrorCode: "PRODUCT_NOT_FOUND",
      nextAttemptAt: new Date("2026-01-01T00:00:00.000Z"),
      sequence: 10n,
      aggregateId: "sale-recoverable",
      payload: {
        eventId: "product-recoverable",
        sequence: 10,
        aggregateId: "sale-recoverable",
        payload: { productSale: { id: "sale-recoverable" } },
      },
    },
    {
      eventId: "table-sale",
      eventType: "transaction.completed",
      syncStatus: "blocked",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
    {
      eventId: "other-product-error",
      eventType: "product_sale.completed",
      syncStatus: "blocked",
      lastErrorCode: "INSUFFICIENT_STOCK",
    },
    {
      eventId: "already-pending",
      eventType: "product_sale.completed",
      syncStatus: "pending",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
  ];
  const originalUpdateMany = prisma.transactionOutbox.updateMany;
  const calls = [];
  prisma.transactionOutbox.updateMany = async ({ where, data }) => {
    calls.push({ where, data });
    const matches = rows.filter(
      (row) =>
        row.eventType === where.eventType &&
        row.syncStatus === where.syncStatus &&
        row.lastErrorCode === where.lastErrorCode
    );
    for (const row of matches) Object.assign(row, data);
    return { count: matches.length };
  };
  t.after(() => {
    prisma.transactionOutbox.updateMany = originalUpdateMany;
  });

  const originalProductEvent = structuredClone(rows[0]);
  await requeueMissingProductEvents();

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].where, {
    eventType: "product_sale.completed",
    syncStatus: "blocked",
    lastErrorCode: "PRODUCT_NOT_FOUND",
  });
  assert.equal(calls[0].data.syncStatus, "pending");
  assert.ok(calls[0].data.nextAttemptAt instanceof Date);
  assert.ok(calls[0].data.nextAttemptAt <= new Date());
  assert.equal(calls[0].data.lastErrorCode, null);
  assert.deepEqual(rows[0], {
    ...originalProductEvent,
    syncStatus: "pending",
    lastErrorCode: null,
    nextAttemptAt: calls[0].data.nextAttemptAt,
  });
  assert.deepEqual(rows.slice(1), [
    {
      eventId: "table-sale",
      eventType: "transaction.completed",
      syncStatus: "blocked",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
    {
      eventId: "other-product-error",
      eventType: "product_sale.completed",
      syncStatus: "blocked",
      lastErrorCode: "INSUFFICIENT_STOCK",
    },
    {
      eventId: "already-pending",
      eventType: "product_sale.completed",
      syncStatus: "pending",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
  ]);

  await requeueMissingProductEvents();
  assert.equal(calls.length, 2);
  assert.equal(rows[0].nextAttemptAt, calls[0].data.nextAttemptAt);
  assert.deepEqual(rows.slice(1), [
    {
      eventId: "table-sale",
      eventType: "transaction.completed",
      syncStatus: "blocked",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
    {
      eventId: "other-product-error",
      eventType: "product_sale.completed",
      syncStatus: "blocked",
      lastErrorCode: "INSUFFICIENT_STOCK",
    },
    {
      eventId: "already-pending",
      eventType: "product_sale.completed",
      syncStatus: "pending",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
  ]);
});
