const assert = require("node:assert/strict");
const { test } = require("node:test");

const { prisma } = require("../dist/local/src/db/prisma");
const {
  changeLocalProductSalePaymentMethod,
  createTableCafeOrder,
  ProductSaleError,
  createLocalProductSale,
  payLocalProductSale,
  settleTableCafeOrders,
} = require("../dist/local/src/services/productSales");

const productId = "00000000-0000-4000-8000-000000000001";
const saleId = "00000000-0000-4000-8000-000000000002";
const cafeSaleId = "00000000-0000-4000-8000-000000000009";
const billingSessionId = "00000000-0000-4000-8000-000000000010";
const tableId = "table-1";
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
        orderType: data.orderType,
        paymentOption: data.paymentOption,
        customerName: data.customerName,
        cashierName: data.cashierName,
        totalAmount: decimal(data.totalAmount),
        note: data.note,
        createdAt: data.createdAt,
        items: data.items.create.map((item) => ({
          ...item,
          unitPrice: decimal(item.unitPrice),
          lineTotal: decimal(item.lineTotal),
        })),
        payments: (data.payments?.create ?? []).map((payment) => ({
          ...payment,
          amount: decimal(payment.amount),
        })),
        billingSessionId: data.billingSessionId ?? null,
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

test("Local product sales reject split payment methods", async (t) => {
  const writes = mockSalePersistence(t);

  await assert.rejects(
    createLocalProductSale(principal, {
      saleId,
      items: [{ productId, quantity: 2 }],
      payments: [
        { paymentType: "tunai", amount: 10_000 },
        { paymentType: "transfer", amount: 15_000 },
      ],
    }),
    (error) =>
      error instanceof ProductSaleError &&
      error.code === "INVALID_PRODUCT_PAYMENT"
  );
  assert.deepEqual(writes, {
    productUpdates: [],
    movements: [],
    outbox: [],
  });
});

test("Local product sale payment correction keeps the amount and queues a new snapshot", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const paymentId = "00000000-0000-4000-8000-000000000006";
  const movementId = "00000000-0000-4000-8000-000000000007";
  const createdAt = new Date("2026-12-06T10:00:00.000Z");
  const sale = {
    id: saleId,
    cashierGlobalId: principal.globalUserId,
    cashierName: principal.name,
    totalAmount: decimal(25_000),
    note: null,
    createdAt,
    items: [
      {
        id: "00000000-0000-4000-8000-000000000008",
        productId,
        productName: "Air mineral",
        quantity: 2,
        unitPrice: decimal(12_500),
        lineTotal: decimal(25_000),
      },
    ],
    payments: [
      {
        id: paymentId,
        paymentType: "transfer",
        amount: decimal(25_000),
        createdAt,
      },
    ],
  };
  const outbox = [];
  prisma.$transaction = async (callback) =>
    callback({
      $queryRaw: async (strings) =>
        strings.join("").includes("nextval") ? [{ sequence: 2n }] : [],
      localProductSale: {
        findFirst: async () => sale,
        findUnique: async () => sale,
      },
      localProductPayment: {
        update: async ({ data }) => {
          sale.payments[0].paymentType = data.paymentType;
        },
      },
      transactionOutbox: {
        findFirst: async () => ({ aggregateVersion: 1n }),
        create: async ({ data }) => outbox.push(data),
      },
      localProductInventoryMovement: {
        findMany: async () => [{ id: movementId, productId }],
      },
    });
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });

  const result = await changeLocalProductSalePaymentMethod(principal, saleId);

  assert.equal(result.payments[0].paymentType, "tunai");
  assert.equal(result.payments[0].amount, 25_000);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].aggregateVersion, 2n);
  assert.equal(
    outbox[0].payload.payload.productSale.payments[0].paymentType,
    "tunai"
  );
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

test("Local product sales allow stock to become negative", async (t) => {
  const writes = mockSalePersistence(t, 1);

  const result = await createLocalProductSale(principal, {
    saleId,
    items: [{ productId, quantity: 2 }],
    payments: [{ paymentType: "tunai", amount: 25_000 }],
  });

  assert.equal(result.sale.totalAmount, 25_000);
  assert.equal(writes.productUpdates[0].data.stockOnHand.decrement, 2);
  assert.equal(writes.movements[0].quantityDelta, -2);
  assert.equal(writes.outbox.length, 1);
});

test("Local product sales persist the selected type and customer in the sync event", async (t) => {
  const writes = mockSalePersistence(t);

  const result = await createLocalProductSale(principal, {
    saleId,
    items: [{ productId, quantity: 1 }],
    payments: [{ paymentType: "tunai", amount: 12_500 }],
    orderType: "courier",
    customerName: "Dewi",
  });

  assert.equal(result.sale.orderType, "courier");
  assert.equal(result.sale.customerName, "Dewi");
  assert.equal(
    writes.outbox[0].payload.payload.productSale.orderType,
    "courier"
  );
  assert.equal(
    writes.outbox[0].payload.payload.productSale.customerName,
    "Dewi"
  );
});

test("Pay-later product orders remain unpaid and are not synced before settlement", async (t) => {
  const writes = mockSalePersistence(t);

  const result = await createLocalProductSale(principal, {
    saleId,
    items: [{ productId, quantity: 1 }],
    payments: [],
    orderType: "courier",
    paymentOption: "later",
    customerName: "Dewi",
  });

  assert.equal(result.sale.paymentOption, "later");
  assert.equal(result.sale.payments.length, 0);
  assert.equal(writes.productUpdates[0].data.stockOnHand.decrement, 1);
  assert.equal(writes.outbox.length, 0);
});

test("Paying a product open bill records one payment, syncs, and returns a printable sale", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const createdAt = new Date("2026-12-23T09:00:00.000Z");
  const sale = {
    id: cafeSaleId,
    billingSessionId: null,
    orderType: "courier",
    paymentOption: "later",
    customerName: "Dewi",
    cashierGlobalId: principal.globalUserId,
    cashierName: principal.name,
    totalAmount: decimal(12_500),
    note: null,
    createdAt,
    items: [
      {
        id: "00000000-0000-4000-8000-000000000011",
        productId,
        productName: "Air mineral",
        quantity: 1,
        unitPrice: decimal(12_500),
        lineTotal: decimal(12_500),
      },
    ],
    payments: [],
  };
  const outbox = [];
  const client = {
    $queryRaw: async (strings) =>
      strings.join("").includes("nextval") ? [{ sequence: 10n }] : [],
    localProductSale: {
      findFirst: async () => sale,
      findUnique: async () => sale,
    },
    localProductPayment: {
      create: async ({ data }) => {
        const amount =
          typeof data.amount.toNumber === "function"
            ? data.amount.toNumber()
            : data.amount;
        sale.payments.push({ ...data, amount: decimal(amount), createdAt });
      },
    },
    transactionOutbox: {
      findFirst: async () => null,
      create: async ({ data }) => outbox.push(data),
    },
    localProductInventoryMovement: {
      findMany: async () => [
        {
          id: "00000000-0000-4000-8000-000000000012",
          productId,
        },
      ],
    },
    localInstallation: {
      findUnique: async () => ({
        installationId: principal.installationId,
        deviceId: principal.deviceId,
      }),
    },
  };
  prisma.$transaction = async (callback) => callback(client);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });

  const result = await payLocalProductSale(principal, cafeSaleId, "transfer");

  assert.equal(result.paid, true);
  assert.equal(result.sale.payments[0].paymentType, "transfer");
  assert.equal(result.sale.orderType, "courier");
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].payload.payload.productSale.customerName, "Dewi");
});

test("Cafe orders attach to an active table bill and reserve stock without payment", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const writes = { sale: null, productUpdates: [], movements: [] };
  const sale = {
    id: cafeSaleId,
    billingSessionId,
    orderType: "table",
    paymentOption: "later",
    customerName: "Rina",
    cashierName: principal.name,
    totalAmount: decimal(25_000),
    note: "Cafe Meja 1",
    createdAt: new Date("2026-12-23T09:00:00.000Z"),
    items: [],
    payments: [],
  };
  const client = {
    $queryRaw: async (strings) =>
      strings.join("").includes("billing_sessions")
        ? [{
            id: billingSessionId,
            relayNumber: 1,
            customerName: "Rina",
            paymentOption: "now",
          }]
        : [],
    localProductSale: {
      findUnique: async () => null,
      create: async ({ data }) => {
        writes.sale = data;
        sale.items = data.items.create.map((item) => ({
          ...item,
          unitPrice: decimal(item.unitPrice),
          lineTotal: decimal(item.lineTotal),
        }));
        return sale;
      },
    },
    localProduct: {
      findMany: async () => [
        {
          id: productId,
          name: "Air mineral",
          price: decimal(12_500),
          stockOnHand: 0,
          isAvailable: true,
        },
      ],
      update: async (data) => writes.productUpdates.push(data),
    },
    localProductInventoryMovement: {
      create: async ({ data }) => writes.movements.push(data),
    },
  };
  prisma.$transaction = async (callback) => callback(client);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });

  const result = await createTableCafeOrder(principal, {
    saleId: cafeSaleId,
    tableId,
    items: [{ productId, quantity: 2 }],
    paymentOption: "later",
  });

  assert.equal(result.created, true);
  assert.equal(result.sale.billingSessionId, billingSessionId);
  assert.equal(result.sale.orderType, "table");
  assert.equal(result.sale.paymentOption, "later");
  assert.equal(result.sale.customerName, "Rina");
  assert.equal(result.sale.totalAmount, 25_000);
  assert.equal(result.sale.payments.length, 0);
  assert.equal(writes.sale.billingSessionId, billingSessionId);
  assert.equal(writes.sale.orderType, "table");
  assert.equal(writes.sale.customerName, "Rina");
  assert.equal(writes.productUpdates[0].data.stockOnHand.decrement, 2);
  assert.equal(writes.movements[0].quantityDelta, -2);
});

test("Pay-now product orders on an already-paid table settle and sync only the product bill", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const createdAt = new Date("2026-12-23T09:00:00.000Z");
  const outbox = [];
  let sale;
  const client = {
    $queryRaw: async (strings) => {
      const query = strings.join("");
      if (query.includes("billing_sessions")) {
        return [{
          id: billingSessionId,
          relayNumber: 1,
          customerName: "Rina",
          paymentOption: "now",
        }];
      }
      if (query.includes("nextval")) return [{ sequence: 10n }];
      return [];
    },
    localProductSale: {
      findUnique: async () => sale ?? null,
      create: async ({ data }) => {
        sale = {
          ...data,
          totalAmount: decimal(data.totalAmount),
          createdAt,
          items: data.items.create.map((item) => ({
            ...item,
            unitPrice: decimal(item.unitPrice),
            lineTotal: decimal(item.lineTotal),
          })),
          payments: (Array.isArray(data.payments.create)
            ? data.payments.create
            : [data.payments.create]).map((payment) => ({
            ...payment,
            amount: decimal(payment.amount),
          })),
        };
        return sale;
      },
    },
    localProduct: {
      findMany: async () => [{
        id: productId,
        name: "Air mineral",
        price: decimal(12_500),
        isAvailable: true,
      }],
      update: async () => {},
    },
    localProductInventoryMovement: {
      create: async () => {},
      findMany: async () => [{ id: "00000000-0000-4000-8000-000000000012", productId }],
    },
    transactionOutbox: {
      findFirst: async () => null,
      create: async ({ data }) => outbox.push(data),
    },
    localInstallation: {
      findUnique: async () => ({
        installationId: principal.installationId,
        deviceId: principal.deviceId,
      }),
    },
  };
  prisma.$transaction = async (callback) => callback(client);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });

  const result = await createTableCafeOrder(principal, {
    saleId: cafeSaleId,
    tableId,
    items: [{ productId, quantity: 1 }],
    paymentOption: "now",
    paymentType: "transfer",
  });

  assert.equal(result.sale.orderType, "table");
  assert.equal(result.sale.paymentOption, "now");
  assert.equal(result.sale.customerName, "Rina");
  assert.equal(result.sale.payments[0].paymentType, "transfer");
  assert.equal(result.sale.totalAmount, 12_500);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].payload.payload.productSale.totalAmount, 12_500);
});

test("Cafe table payment settles linked orders and queues their Cloud snapshots", async (t) => {
  const transactionMethod = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  const createdAt = new Date("2026-12-23T09:00:00.000Z");
  const sale = {
    id: cafeSaleId,
    billingSessionId,
    orderType: "table",
    customerName: "Rina",
    cashierGlobalId: principal.globalUserId,
    cashierName: principal.name,
    totalAmount: decimal(25_000),
    note: "Cafe Meja 1",
    createdAt,
    items: [
      {
        id: "00000000-0000-4000-8000-000000000011",
        productId,
        productName: "Air mineral",
        quantity: 2,
        unitPrice: decimal(12_500),
        lineTotal: decimal(25_000),
      },
    ],
    payments: [],
  };
  const outbox = [];
  const movementId = "00000000-0000-4000-8000-000000000012";
  const client = {
    $queryRaw: async () => [{ sequence: 10n }],
    localProductSale: {
      findMany: async () => [sale],
      findUnique: async () => sale,
    },
    localProductPayment: {
      create: async ({ data }) => {
        sale.payments.push({
          ...data,
          amount: decimal(
            typeof data.amount.toNumber === "function"
              ? data.amount.toNumber()
              : data.amount
          ),
          createdAt,
        });
      },
    },
    transactionOutbox: {
      findFirst: async () => null,
      create: async ({ data }) => outbox.push(data),
    },
    localProductInventoryMovement: {
      findMany: async () => [{ id: movementId, productId }],
    },
    localInstallation: {
      findUnique: async () => ({
        installationId: principal.installationId,
        deviceId: principal.deviceId,
      }),
    },
  };
  prisma.$transaction = async (callback) => callback(client);
  t.after(() => {
    Object.defineProperty(prisma, "$transaction", transactionMethod);
  });

  await settleTableCafeOrders(client, billingSessionId, "transfer");

  assert.equal(sale.payments.length, 1);
  assert.equal(sale.payments[0].paymentType, "transfer");
  assert.equal(sale.payments[0].amount.toNumber(), 25_000);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].payload.payload.productSale.orderType, "table");
  assert.equal(outbox[0].payload.payload.productSale.customerName, "Rina");
  assert.equal(outbox[0].payload.payload.productSale.billingSessionId, billingSessionId);
  assert.equal(outbox[0].payload.payload.productSale.payments[0].paymentType, "transfer");
});
