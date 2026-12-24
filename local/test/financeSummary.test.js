const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  aggregateFinanceSummary,
  getFinanceBusinessDayRange,
} = require("../dist/local/src/services/financeSummary");

test("assigns the daily report to a 4 AM Makassar business day", () => {
  const range = getFinanceBusinessDayRange("2026-12-24");

  assert.equal(range.start.toISOString(), "2026-12-23T20:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-24T20:00:00.000Z");
});

test("aggregates paid table and product amounts by method and alcohol category", () => {
  const summary = aggregateFinanceSummary(
    [
      {
        paymentType: "tunai",
        totalAmount: 60_000,
        payments: [],
      },
      {
        paymentType: "tunai",
        totalAmount: 15_000,
        payments: [{ paymentType: "transfer", amount: 15_000 }],
      },
    ],
    [
      {
        payments: [
          { paymentType: "tunai", amount: 30_000 },
          { paymentType: "transfer", amount: 15_000 },
        ],
        items: [
          { categoryName: "Alcohol", lineTotal: 10_000 },
          { categoryName: "Snack", lineTotal: 35_000 },
        ],
      },
    ]
  );

  assert.deepEqual(summary, {
    meja: { tunai: 60_000, transfer: 15_000 },
    alcohol: { tunai: 6_667, transfer: 3_333 },
    produk: { tunai: 23_333, transfer: 11_667 },
    total: 120_000,
  });
});
