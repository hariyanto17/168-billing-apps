const assert = require("node:assert/strict");
const { test } = require("node:test");

const { prisma } = require("../dist/cloud-be/src/db/prisma");
const {
  getCloudSalesReport,
  ingestTransactionEvents,
} = require("../dist/cloud-be/src/services/syncService");

test("Cloud accepts product sale snapshots when a catalog product is no longer present", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const writes = { events: [], sales: [], productUpdates: [], movements: [] };
  const installationId = "00000000-0000-4000-8000-000000000001";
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
            paymentType: "qris",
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
      findUnique: async () => null,
      create: async ({ data }) => writes.events.push(data),
    },
    cloudProductSale: {
      findUnique: async () => null,
      create: async ({ data }) => writes.sales.push(data),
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

  assert.deepEqual(result.acknowledged, [event.eventId]);
  assert.equal(writes.events.length, 1);
  assert.equal(writes.sales.length, 1);
  assert.equal(
    writes.sales[0].items.create[0].productName,
    "Archived product snapshot"
  );
  assert.deepEqual(writes.productUpdates, []);
  assert.deepEqual(writes.movements, []);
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
  prisma.cloudInstallation.findUnique = async () => ({
    installationId: "00000000-0000-4000-8000-000000000001",
  });
  prisma.cloudTransaction.findMany = async (query) => {
    transactionQuery = query;
    return [
      {
        transactionId: "00000000-0000-4000-8000-000000000002",
        tableId: "PS-1",
        relayNumber: 1,
        location: "ps",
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
          paymentType: "qris",
          amount: { toNumber: () => 15 },
          createdAt: new Date("2026-12-05T11:30:00.000Z"),
        },
      ],
    },
  ];
  t.after(() => {
    Object.defineProperty(prisma.cloudInstallation, "findUnique", installationMethod);
    Object.defineProperty(prisma.cloudTransaction, "findMany", transactionMethod);
    Object.defineProperty(prisma.cloudProductSale, "findMany", productSaleMethod);
  });

  const report = await getCloudSalesReport(
    new Date("2026-12-05T00:00:00.000Z"),
    new Date("2026-12-06T00:00:00.000Z")
  );

  assert.equal(transactionQuery.select.location, true);
  assert.equal(transactionQuery.select.sourceUpdatedAt, true);
  assert.equal(report.transactions[0].location, "ps");
  assert.equal(report.transactions[0].updatedAt, updatedAt);
  assert.equal(report.productSales[0].payments[0].paymentType, "qris");
  assert.equal(report.summary.transactionCount, 2);
  assert.equal(report.summary.grossSales, 40);
});
