const assert = require("node:assert/strict");
const { test } = require("node:test");

const { prisma } = require("../dist/local/src/db/prisma");
const {
  ProductSaleError,
  createLocalProductSale,
} = require("../dist/local/src/services/productSales");

const productId = "00000000-0000-4000-8000-000000000001";
const saleId = "00000000-0000-4000-8000-000000000002";
const decimal = (value) => ({ toNumber: () => value });
const principal = {
  globalUserId: "00000000-0000-4000-8000-000000000003",
  name: "Kasir",
  installationId: "00000000-0000-4000-8000-000000000004",
  deviceId: "00000000-0000-4000-8000-000000000005",
};

const mockSalePersistence = (t, stockOnHand = 5) => {
  const methods = [
    [prisma.localProductSale, "findUnique"],
    [prisma, "$transaction"],
  ].map(([target, name]) => ({
    target,
    name,
    descriptor: Object.getOwnPropertyDescriptor(target, name),
  }));
  prisma.localProductSale.findUnique = async () => null;

  const writes = { productUpdates: [], movements: [], outbox: [] };
  const client = {
    $queryRaw: async (strings) =>
      strings.join("").includes("nextval")
        ? [{ sequence: 1n }]
        : [],
    localProductSale: {
      findUnique: async () => null,
      create: async ({ data }) => ({
        id: data.id,
        cashierName: data.cashierName,
        totalAmount: decimal(data.totalAmount),
        note: data.note,
        createdAt: data.createdAt,
        items: data.items.create.map((item) => ({
          ...item,
          unitPrice: decimal(item.unitPrice),
          lineTotal: decimal(item.lineTotal),
        })),
        payments: data.payments.create.map((payment) => ({
          ...payment,
          amount: decimal(payment.amount),
        })),
      }),
    },
    localProduct: {
      findMany: async () => [
        {
          id: productId,
          name: "Air mineral",
          price: decimal(12_500),
          stockOnHand,
          isAvailable: true,
        },
      ],
      update: async (data) => writes.productUpdates.push(data),
    },
    localProductInventoryMovement: {
      create: async ({ data }) => writes.movements.push(data),
    },
    transactionOutbox: {
      create: async ({ data }) => writes.outbox.push(data),
    },
  };
  prisma.$transaction = async (callback) => callback(client);
  t.after(() => {
    for (const { target, name, descriptor } of methods) {
      Object.defineProperty(target, name, descriptor);
    }
  });
  return writes;
};

test("Local product sales atomically decrement stock and queue an offline sync event", async (t) => {
  const writes = mockSalePersistence(t);
  const result = await createLocalProductSale(principal, {
    saleId,
    items: [{ productId, quantity: 2 }],
    payments: [{ paymentType: "transfer", amount: 25_000 }],
  });

  assert.equal(result.sale.totalAmount, 25_000);
  assert.equal(result.created, true);
  assert.equal(writes.productUpdates.length, 1);
  assert.equal(writes.productUpdates[0].data.stockOnHand.decrement, 2);
  assert.equal(writes.movements[0].quantityDelta, -2);
  assert.equal(writes.outbox.length, 1);
  assert.equal(writes.outbox[0].syncStatus, "pending");
  assert.equal(writes.outbox[0].payload.eventType, "product_sale.completed");
});

test("replayed product sales are marked as existing", async (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(
    prisma.localProductSale,
    "findUnique"
  );
  prisma.localProductSale.findUnique = async () => ({
    id: saleId,
    cashierName: principal.name,
    totalAmount: decimal(25_000),
    note: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    items: [],
    payments: [],
  });
  t.after(() => {
    Object.defineProperty(prisma.localProductSale, "findUnique", descriptor);
  });

  const result = await createLocalProductSale(principal, {
    saleId,
    items: [{ productId, quantity: 2 }],
    payments: [{ paymentType: "transfer", amount: 25_000 }],
  });

  assert.equal(result.created, false);
  assert.equal(result.sale.id, saleId);
});

test("Local product sales reject insufficient stock before writing any sale data", async (t) => {
  const writes = mockSalePersistence(t, 1);

  await assert.rejects(
    createLocalProductSale(principal, {
      saleId,
      items: [{ productId, quantity: 2 }],
      payments: [{ paymentType: "tunai", amount: 25_000 }],
    }),
    (error) =>
      error instanceof ProductSaleError &&
      error.code === "INSUFFICIENT_STOCK"
  );
  assert.deepEqual(writes, {
    productUpdates: [],
    movements: [],
    outbox: [],
  });
});
