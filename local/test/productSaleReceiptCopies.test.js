const assert = require("node:assert/strict");
const { mock, test } = require("node:test");

const printer = require("../dist/local/src/services/printer");
const { printProductSaleReceipt } = require("../dist/local/src/services/productSaleReceipt");

test("prints two identical copies for a paid product bill", async () => {
  const printedReceipts = [];
  const printerMock = mock.method(
    printer,
    "printerProductSaleService",
    async (sale) => {
      printedReceipts.push(sale);
    }
  );

  try {
    printProductSaleReceipt({
      id: "paid-product-sale",
      cashierName: "Cashier",
      totalAmount: 10_000,
      note: null,
      createdAt: new Date("2026-12-24T08:00:00.000Z"),
      items: [],
      payments: [{ paymentType: "tunai", amount: 10_000 }],
    });
    await printer.enqueuePrinterTask(async () => undefined);
    assert.equal(printedReceipts.length, 2);
    assert.deepEqual(printedReceipts[0], printedReceipts[1]);
    assert.equal("copyLabel" in printedReceipts[0], false);
  } finally {
    printerMock.mock.restore();
  }
});
