const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");

const { prisma } = require("../dist/cloud-be/src/db/prisma");
const { Prisma } = require("../dist/cloud-be/src/generated/prisma/client");
const {
  getCloudSalesReport,
  ingestTransactionEvents,
} = require("../dist/cloud-be/src/services/syncService");

test("Cloud accepts product sale snapshots when a catalog product is no longer present", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const writes = {
    events: [],
    sales: [],
    payments: [],
    productUpdates: [],
    movements: [],
  };
  const state = { events: new Map(), sale: null };
  const decimal = (value) => ({ toNumber: () => value });
  const installationId = "00000000-0000-4000-8000-000000000001";
  const billingSessionId = "00000000-0000-4000-8000-000000000010";
  const event = {
    eventId: "00000000-0000-4000-8000-000000000002",
    installationId,
    deviceId: "00000000-0000-4000-8000-000000000003",
    sequence: 2,
    eventType: "product_sale.completed",
    schemaVersion: 1,
    aggregateId: "00000000-0000-4000-8000-000000000004",
    aggregateVersion: 1,
    occurredAt: "2026-12-06T10:00:00.000Z",
    payload: {
      productSale: {
        id: "00000000-0000-4000-8000-000000000004",
        billingSessionId,
        orderType: "table",
        customerName: "Rina",
        cashierGlobalId: null,
        cashierName: "Cashier",
        totalAmount: 25_000,
        note: null,
        createdAt: "2026-12-06T10:00:00.000Z",
        items: [
          {
            id: "00000000-0000-4000-8000-000000000005",
            inventoryMovementId: "00000000-0000-4000-8000-000000000006",
            productId: "00000000-0000-4000-8000-000000000007",
            productName: "Archived product snapshot",
            quantity: 1,
            unitPrice: 25_000,
            lineTotal: 25_000,
          },
        ],
        payments: [
          {
            id: "00000000-0000-4000-8000-000000000008",
            paymentType: "transfer",
            amount: 25_000,
            createdAt: "2026-12-06T10:00:00.000Z",
          },
        ],
      },
    },
  };
  const client = {
    $queryRaw: async () => [],
    cloudInstallation: {
      findUnique: async () => ({ installationId }),
      update: async () => ({}),
    },
    cloudSyncEvent: {
      findUnique: async ({ where }) => state.events.get(where.eventId) ?? null,
      findFirst: async () => {
        const latest = [...state.events.values()]
          .filter((stored) => stored.aggregateId === event.aggregateId)
          .sort((left, right) =>
            left.aggregateVersion > right.aggregateVersion ? -1 : 1
          )[0];
        return latest ? { aggregateVersion: latest.aggregateVersion } : null;
      },
      create: async ({ data }) => {
        writes.events.push(data);
        state.events.set(data.eventId, data);
      },
    },
    cloudProductSale: {
      findUnique: async () => state.sale,
      create: async ({ data }) => {
        writes.sales.push(data);
        state.sale = {
          ...data,
          totalAmount: decimal(data.totalAmount),
          sourceCreatedAt: data.sourceCreatedAt,
          items: data.items.create.map((item) => ({
            ...item,
            unitPrice: decimal(item.unitPrice),
            lineTotal: decimal(item.lineTotal),
          })),
        };
      },
      update: async ({ data }) => {
        state.sale = { ...state.sale, ...data };
      },
    },
    cloudProductPayment: {
      deleteMany: async () => {
        writes.payments = [];
      },
      createMany: async ({ data }) => {
        writes.payments = data;
      },
    },
    product: {
      findMany: async () => [],
      update: async ({ data }) => writes.productUpdates.push(data),
    },
    productInventoryMovement: {
      create: async ({ data }) => writes.movements.push(data),
    },
  };
  prisma.$transaction = async (callback) => callback(client);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });

  const result = await ingestTransactionEvents([event]);
  assert.equal(writes.sales[0].billingSessionId, billingSessionId);
  assert.equal(writes.sales[0].orderType, "table");
  assert.equal(writes.sales[0].customerName, "Rina");
  const correctionEvent = {
    ...event,
    eventId: "00000000-0000-4000-8000-000000000009",
    sequence: 3,
    aggregateVersion: 2,
    occurredAt: "2026-12-06T10:01:00.000Z",
    payload: {
      productSale: {
        ...event.payload.productSale,
        payments: [
          {
            ...event.payload.productSale.payments[0],
            paymentType: "tunai",
          },
        ],
      },
    },
  };
  const correctionResult = await ingestTransactionEvents([correctionEvent]);

  assert.deepEqual(result.acknowledged, [event.eventId]);
  assert.deepEqual(correctionResult.acknowledged, [correctionEvent.eventId]);
  assert.equal(writes.events.length, 2);
  assert.equal(writes.sales.length, 1);
  assert.equal(
    writes.sales[0].items.create[0].productName,
    "Archived product snapshot"
  );
  assert.deepEqual(writes.productUpdates, []);
  assert.deepEqual(writes.movements, []);
  assert.equal(state.sale.eventId, correctionEvent.eventId);
  assert.equal(writes.payments.length, 1);
  assert.equal(writes.payments[0].paymentType, "tunai");
});

const createTransactionEvent = ({
  eventId = randomUUID(),
  transactionId = randomUUID(),
  sequence,
  totalAmount = 6000,
} = {}) => {
  const occurredAt = "2026-12-06T10:00:00.000Z";
  return {
    eventId,
    installationId: "00000000-0000-4000-8000-000000000001",
    deviceId: "00000000-0000-4000-8000-000000000003",
    sequence,
    eventType: "transaction.completed",
    schemaVersion: 1,
    aggregateId: transactionId,
    aggregateVersion: 1,
    occurredAt,
    payload: {
      transaction: {
        id: transactionId,
        tableId: "table-1",
        relayNumber: 1,
        cashierName: "Cashier",
        customerName: "Customer",
        startTime: "2026-12-06T09:00:00.000Z",
        endTime: occurredAt,
        durationSeconds: 3600,
        paymentType: "tunai",
        paymentOption: "now",
        paymentStatus: "paid",
        pricingType: "hourly",
        promoId: null,
        totalAmount,
        pricingSnapshot: { tiers: [] },
        billingRuleSnapshot: { timezone: "Asia/Jakarta" },
        note: null,
        createdAt: occurredAt,
        updatedAt: occurredAt,
        payments: [],
      },
    },
  };
};

const createMemorySyncDatabase = (t, { uniqueErrorTarget } = {}) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const installationId = "00000000-0000-4000-8000-000000000001";
  const state = { events: new Map(), transactions: new Map() };
  const client = {
    $queryRaw: async () => [],
    cloudInstallation: {
      findUnique: async () => ({ installationId }),
      update: async () => ({}),
    },
    cloudSyncEvent: {
      findUnique: async ({ where }) => state.events.get(where.eventId) ?? null,
      create: async ({ data }) => {
        if (uniqueErrorTarget) {
          throw new Prisma.PrismaClientKnownRequestError(
            "Unique constraint failed",
            {
              clientVersion: "test",
              code: "P2002",
              meta: { target: uniqueErrorTarget },
            }
          );
        }
        const aggregateVersionConflict = [...state.events.values()].some(
          (existing) =>
            existing.installationId === data.installationId &&
            existing.aggregateId === data.aggregateId &&
            existing.aggregateVersion === data.aggregateVersion
        );
        if (aggregateVersionConflict) {
          throw new Prisma.PrismaClientKnownRequestError(
            "Unique constraint failed",
            {
              clientVersion: "test",
              code: "P2002",
              meta: {
                target: [
                  "installationId",
                  "aggregateId",
                  "aggregateVersion",
                ],
              },
            }
          );
        }
        state.events.set(data.eventId, data);
        return data;
      },
    },
    cloudTransaction: {
      findUnique: async ({ where }) =>
        state.transactions.get(where.transactionId) ?? null,
      create: async ({ data }) => {
        state.transactions.set(data.transactionId, data);
        return data;
      },
      update: async ({ where, data }) => {
        const updated = {
          ...state.transactions.get(where.transactionId),
          ...data,
        };
        state.transactions.set(where.transactionId, updated);
        return updated;
      },
    },
  };
  prisma.$transaction = async (callback) => {
    const eventsBefore = new Map(state.events);
    const transactionsBefore = new Map(state.transactions);
    try {
      return await callback(client);
    } catch (error) {
      state.events = eventsBefore;
      state.transactions = transactionsBefore;
      throw error;
    }
  };
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });
  return state;
};

test("Cloud accepts a new event ID when its sequence was used by another event", async (t) => {
  const state = createMemorySyncDatabase(t);
  const first = createTransactionEvent({ sequence: 12 });
  const second = createTransactionEvent({ sequence: 12 });

  const firstResult = await ingestTransactionEvents([first]);
  const secondResult = await ingestTransactionEvents([second]);

  assert.deepEqual(firstResult.acknowledged, [first.eventId]);
  assert.deepEqual(secondResult.acknowledged, [second.eventId]);
  assert.equal(state.events.size, 2);
  assert.equal(state.transactions.size, 2);
});

test("Cloud idempotently acknowledges the same event ID and payload with a new sequence", async (t) => {
  const state = createMemorySyncDatabase(t);
  const event = createTransactionEvent({ sequence: 3 });
  await ingestTransactionEvents([event]);

  const replay = {
    ...event,
    sequence: 103,
  };
  const result = await ingestTransactionEvents([replay]);

  assert.deepEqual(result.acknowledged, [event.eventId]);
  assert.equal(state.events.size, 1);
  assert.equal(state.transactions.size, 1);
});

test("Cloud deduplicates identical event IDs within a batch", async (t) => {
  const state = createMemorySyncDatabase(t);
  const event = createTransactionEvent({ sequence: 14 });
  const duplicate = { ...event, sequence: 114 };

  const result = await ingestTransactionEvents([event, duplicate]);

  assert.deepEqual(result.acknowledged, [event.eventId]);
  assert.equal(state.events.size, 1);
  assert.equal(state.transactions.size, 1);
});

test("Cloud rejects an event ID replay with a changed payload", async (t) => {
  createMemorySyncDatabase(t);
  const event = createTransactionEvent({ sequence: 4 });
  await ingestTransactionEvents([event]);

  const changedPayload = createTransactionEvent({
    eventId: event.eventId,
    transactionId: event.aggregateId,
    sequence: 104,
    totalAmount: 7000,
  });

  await assert.rejects(
    ingestTransactionEvents([changedPayload]),
    (error) => error.code === "EVENT_ID_CONFLICT"
  );
});

test("Cloud reports aggregate-version conflicts without calling them sequence conflicts", async (t) => {
  createMemorySyncDatabase(t);
  const existing = createTransactionEvent({ sequence: 5 });
  await ingestTransactionEvents([existing]);

  const conflict = createTransactionEvent({
    transactionId: existing.aggregateId,
    sequence: 500,
  });
  await assert.rejects(
    ingestTransactionEvents([conflict]),
    (error) =>
      error.code === "AGGREGATE_VERSION_CONFLICT" &&
      error.code !== "SYNC_SEQUENCE_CONFLICT"
  );
});

test("Cloud maps unclassified unique conflicts to a general sync conflict", async (t) => {
  createMemorySyncDatabase(t, { uniqueErrorTarget: ["eventId"] });
  const event = createTransactionEvent({ sequence: 9 });

  await assert.rejects(
    ingestTransactionEvents([event]),
    (error) =>
      error.code === "SYNC_CONFLICT" &&
      error.code !== "SYNC_SEQUENCE_CONFLICT" &&
      error.diagnosticCause.code === "P2002"
  );
});

test("Cloud rolls back every event in a batch when one event conflicts", async (t) => {
  const state = createMemorySyncDatabase(t);
  const existing = createTransactionEvent({ sequence: 6 });
  await ingestTransactionEvents([existing]);

  const precedingBatchEvent = createTransactionEvent({ sequence: 7 });
  const conflictingBatchEvent = createTransactionEvent({
    transactionId: existing.aggregateId,
    sequence: 8,
  });
  await assert.rejects(
    ingestTransactionEvents([precedingBatchEvent, conflictingBatchEvent]),
    (error) => error.code === "AGGREGATE_VERSION_CONFLICT"
  );

  assert.equal(state.events.size, 1);
  assert.equal(state.events.has(precedingBatchEvent.eventId), false);
  assert.equal(state.transactions.size, 1);
  assert.equal(state.transactions.has(precedingBatchEvent.aggregateId), false);
});

test("Cloud sales reports include table and product sales with payment history", async (t) => {
  const updatedAt = new Date("2026-12-05T12:00:00.000Z");
  let transactionQuery;
  const installationMethod = Object.getOwnPropertyDescriptor(
    prisma.cloudInstallation,
    "findUnique"
  );
  const transactionMethod = Object.getOwnPropertyDescriptor(
    prisma.cloudTransaction,
    "findMany"
  );
  const productSaleMethod = Object.getOwnPropertyDescriptor(
    prisma.cloudProductSale,
    "findMany"
  );
  const productMethod = Object.getOwnPropertyDescriptor(
    prisma.product,
    "findMany"
  );
  prisma.cloudInstallation.findUnique = async () => ({
    installationId: "00000000-0000-4000-8000-000000000001",
  });
  prisma.cloudTransaction.findMany = async (query) => {
    transactionQuery = query;
    return [
      {
        transactionId: "00000000-0000-4000-8000-000000000002",
        tableId: "table-1",
        relayNumber: 1,
        cashierName: "Cashier",
        customerName: "Customer",
        startTime: new Date("2026-12-05T11:00:00.000Z"),
        endTime: new Date("2026-12-05T12:00:00.000Z"),
        durationSeconds: 3600,
        paymentType: "tunai",
        paymentOption: "now",
        paymentStatus: "paid",
        pricingType: "hourly",
        promoId: null,
        totalAmount: {
          mul: () => ({ toNumber: () => 2500 }),
          toNumber: () => 25,
        },
        payments: [],
        sourceCreatedAt: new Date("2026-12-05T11:00:00.000Z"),
        sourceUpdatedAt: updatedAt,
        receivedAt: new Date("2026-12-05T12:01:00.000Z"),
      },
    ];
  };
  prisma.cloudProductSale.findMany = async () => [
    {
      id: "00000000-0000-4000-8000-000000000003",
      cashierName: "Cashier",
      totalAmount: {
        mul: () => ({ toNumber: () => 1500 }),
        toNumber: () => 15,
      },
      note: null,
      sourceCreatedAt: new Date("2026-12-05T11:30:00.000Z"),
      receivedAt: new Date("2026-12-05T12:01:00.000Z"),
      items: [
        {
          id: "00000000-0000-4000-8000-000000000004",
          productId: "00000000-0000-4000-8000-000000000005",
          productName: "Air mineral",
          quantity: 1,
          unitPrice: { toNumber: () => 15 },
          lineTotal: { toNumber: () => 15 },
        },
      ],
      payments: [
        {
          id: "00000000-0000-4000-8000-000000000006",
          paymentType: "transfer",
          amount: { toNumber: () => 15 },
          createdAt: new Date("2026-12-05T11:30:00.000Z"),
        },
      ],
    },
  ];
  prisma.product.findMany = async () => [
    {
      id: "00000000-0000-4000-8000-000000000005",
      category: { name: "Alcohol" },
    },
  ];
  t.after(() => {
    Object.defineProperty(prisma.cloudInstallation, "findUnique", installationMethod);
    Object.defineProperty(prisma.cloudTransaction, "findMany", transactionMethod);
    Object.defineProperty(prisma.cloudProductSale, "findMany", productSaleMethod);
    Object.defineProperty(prisma.product, "findMany", productMethod);
  });

  const report = await getCloudSalesReport(
    new Date("2026-12-05T00:00:00.000Z"),
    new Date("2026-12-06T00:00:00.000Z")
  );

  assert.equal("location" in transactionQuery.select, false);
  assert.equal(transactionQuery.select.sourceUpdatedAt, true);
  assert.equal("location" in report.transactions[0], false);
  assert.equal(report.transactions[0].updatedAt, updatedAt);
  assert.equal(report.productSales[0].payments[0].paymentType, "transfer");
  assert.equal(report.productSales[0].items[0].categoryName, "Alcohol");
  assert.equal(report.summary.transactionCount, 2);
  assert.equal(report.summary.grossSales, 40);
});
