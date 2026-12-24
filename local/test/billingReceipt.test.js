const assert = require("node:assert/strict");
const { mock, test } = require("node:test");

const printer = require("../dist/local/src/services/printer");
const {
  buildBillingReceipt,
  buildBillingReceiptPreview,
  printBillingReceipt,
} = require("../dist/local/src/services/billingReceipt");

const receiptInput = {
  cashierName: "Cashier",
  paymentType: "transfer",
  customerName: "Customer",
  relayNumber: 2,
  startTime: new Date("2025-01-01T04:00:00.000Z"),
  durationSeconds: 60 * 60,
  pricingTiers: [{ from: "00:00", to: "23:59", price: 12000 }],
  promos: [],
  selectedPromoId: null,
  billingTimezone: "Asia/Makassar",
};

test("builds a pay-now receipt using the selected fixed duration", () => {
  assert.deepEqual(buildBillingReceipt(receiptInput), {
    cashierName: "Cashier",
    paymentType: "transfer",
    customerName: "Customer",
    peiceHour: 12000,
    runningTimeSeconds: 3600,
    totalAmount: 12000,
    roomName: "Meja Billiard",
    table: "Meja 2",
  });
});

test("uses the selected promo amount on the receipt", () => {
  const receipt = buildBillingReceipt({
    ...receiptInput,
    durationSeconds: 2 * 60 * 60,
    promos: [{ id: "promo-1", name: "Promo", price: 20000 }],
    selectedPromoId: "promo-1",
  });

  assert.equal(receipt.totalAmount, 20000);
});

test("combines the table and cafe products into one receipt total", () => {
  const receipt = buildBillingReceipt({
    ...receiptInput,
    tableAmount: 12_000,
    productTotalAmount: 25_000,
    productItems: [
      { productName: "Air mineral", quantity: 2, lineTotal: 25_000 },
    ],
  });

  assert.equal(receipt.totalAmount, 37_000);
  assert.deepEqual(receipt.productItems, [
    { productName: "Air mineral", quantity: 2, lineTotal: 25_000 },
  ]);
});

test("builds a clearly marked unpaid bill preview without a payment method", () => {
  const preview = buildBillingReceiptPreview({
    ...receiptInput,
    tableAmount: 12_000,
    productTotalAmount: 25_000,
    productItems: [
      { productName: "Air mineral", quantity: 2, lineTotal: 25_000 },
    ],
  });

  assert.equal(preview.isPreview, true);
  assert.equal(preview.paymentType, "bb");
  assert.equal(preview.totalAmount, 37_000);
});

test("prints two identical copies for a paid table bill", async () => {
  const printedReceipts = [];
  const printerMock = mock.method(printer, "printerService", async (receipt) => {
    printedReceipts.push(receipt);
  });

  try {
    printBillingReceipt(receiptInput);
    await printer.enqueuePrinterTask(async () => undefined);
    assert.equal(printedReceipts.length, 2);
    assert.deepEqual(printedReceipts[0], printedReceipts[1]);
    assert.equal("copyLabel" in printedReceipts[0], false);
  } finally {
    printerMock.mock.restore();
  }
});
