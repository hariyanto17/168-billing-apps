const assert = require("node:assert/strict");
const { test } = require("node:test");

process.env.BUSINESS_TIMEZONE = "Asia/Makassar";

const {
  calculateHourlyRate,
  calculateCurrentPayment,
  calculateFinalPayment,
} = require("../dist/local-be/src/services/priceCalculator");

const startTimeMs = Date.UTC(2025, 0, 1, 12);
const pricingTiers = [{ from: "00:00", to: "23:59", price: 45000 }];

const hourlyAmount = (runningTimeSeconds, hourlyRate = 45000) =>
  calculateCurrentPayment(
    null,
    [],
    runningTimeSeconds,
    hourlyRate,
    [{ ...pricingTiers[0], price: hourlyRate }],
    startTimeMs,
  ).amount;

test("preserves existing hourly billing at duration boundaries", async (t) => {
  const cases = [
    [1, 0],
    [30, 0],
    [59, 0],
    [60, 0],
    [61, 0],
    [5 * 60, 0],
    [10 * 60, 0],
    [10 * 60 + 1, 15000],
    [15 * 60, 15000],
    [30 * 60, 23000],
    [45 * 60, 38000],
    [59 * 60, 45000],
    [60 * 60, 45000],
    [61 * 60, 45000],
    [90 * 60, 68000],
    [120 * 60, 90000],
    [30 * 24 * 60 * 60, 32400000],
  ];

  for (const [seconds, expectedAmount] of cases) {
    await t.test(`${seconds} seconds costs Rp${expectedAmount}`, () => {
      assert.equal(hourlyAmount(seconds), expectedAmount);
    });
  }
});

test("applies existing Rp1,000 rounding only when needed", () => {
  assert.equal(hourlyAmount(30 * 60, 42000), 21000);
  assert.equal(hourlyAmount(30 * 60, 45000), 23000);
});

test("promotional pricing stays fixed regardless of elapsed duration", () => {
  const promos = [{ id: "promo-1", name: "Promo", price: 27500 }];

  assert.equal(
    calculateCurrentPayment(
      "promo-1",
      promos,
      60,
      45000,
      pricingTiers,
      startTimeMs,
    ).amount,
    27500,
  );
  assert.equal(
    calculateCurrentPayment(
      "promo-1",
      promos,
      24 * 60 * 60,
      45000,
      pricingTiers,
      startTimeMs,
    ).amount,
    27500,
  );
});

test("keeps the existing promoId fallback when selectedPromoId is cleared", () => {
  assert.equal(
    calculateFinalPayment(
      {
        startTime: new Date(startTimeMs),
        pricingTiers,
        promos: [{ id: "promo-1", name: "Promo", price: 27500 }],
        promoId: "promo-1",
        selectedPromoId: null,
      },
      24 * 60 * 60,
    ).amount,
    27500,
  );
});

test("chooses the Makassar tariff at session start and keeps it across boundaries", () => {
  const tiers = [
    { from: "08:00", to: "20:00", price: 45000 },
    { from: "20:00", to: "08:00", price: 60000 },
  ];
  const startAtMakassar1930 = Date.UTC(2025, 0, 1, 11, 30);

  assert.equal(calculateHourlyRate(tiers, startAtMakassar1930), 45000);
  assert.equal(
    calculateCurrentPayment(
      null,
      [],
      2 * 60 * 60,
      60000,
      tiers,
      startAtMakassar1930,
    ).amount,
    90000,
  );
});

test("uses a table-specific hourly override instead of the branch default", () => {
  const startTime = new Date(Date.UTC(2025, 0, 1, 2));
  const branchDefault = [{ from: "00:00", to: "23:59", price: 50000 }];
  const tableOverride = [{ from: "00:00", to: "23:59", price: 70000 }];

  assert.equal(
    calculateFinalPayment({ startTime, pricingTiers: branchDefault }, 60 * 60)
      .amount,
    50000,
  );
  assert.equal(
    calculateFinalPayment({ startTime, pricingTiers: tableOverride }, 60 * 60)
      .amount,
    70000,
  );
});

test("accepts the Unix epoch as an explicit session start", () => {
  const tiers = [
    { from: "08:00", to: "20:00", price: 45000 },
    { from: "20:00", to: "08:00", price: 60000 },
  ];

  assert.equal(
    calculateCurrentPayment(null, [], 60 * 60, 60000, tiers, 0).amount,
    45000,
  );
});
