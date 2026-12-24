import {
  calculateFinalPayment,
  calculateHourlyRate,
  PricingTier,
  Promo,
} from "./priceCalculator";
import { BUSINESS_TIMEZONE } from "../config/constants";
import { prisma } from "../db/prisma";
import { enqueuePrinterTask, printerService } from "./printer";
import { PaymentMethodEnum, PrinterData } from "../utils/interface";
import { logger } from "./logger";
import type { LocalPrincipal } from "./authService";
import { getPendingTableCafeOrders } from "./productSales";

export interface BillingReceiptInput {
  cashierName: string;
  paymentType: PaymentMethodEnum;
  customerName: string;
  relayNumber: number;
  startTime: Date;
  durationSeconds: number;
  pricingTiers: PricingTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  billingTimezone: string;
  tableAmount?: number;
  productItems?: Array<{
    productName: string;
    quantity: number;
    lineTotal: number;
  }>;
  productTotalAmount?: number;
}

export class BillingReceiptError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "BillingReceiptError";
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const parsePricingSnapshot = (value: unknown): {
  pricingTiers: PricingTier[];
  promos: Promo[];
  selectedPromoId: string | null;
} => {
  if (!isRecord(value)) {
    throw new Error("The transaction has an invalid pricing snapshot.");
  }
  if (!Array.isArray(value.pricingTiers) || !Array.isArray(value.promos)) {
    throw new Error("The transaction has an invalid pricing snapshot.");
  }
  const pricingTiers = value.pricingTiers.map((entry): PricingTier => {
    if (
      !isRecord(entry) ||
      typeof entry.price !== "number" ||
      !Number.isFinite(entry.price) ||
      !(
        (typeof entry.from === "string" && typeof entry.to === "string") ||
        (typeof entry.fromHour === "number" &&
          typeof entry.toHour === "number")
      )
    ) {
      throw new Error("The transaction has an invalid pricing tier.");
    }
    return {
      ...(typeof entry.from === "string" ? { from: entry.from } : {}),
      ...(typeof entry.to === "string" ? { to: entry.to } : {}),
      ...(typeof entry.fromHour === "number"
        ? { fromHour: entry.fromHour }
        : {}),
      ...(typeof entry.toHour === "number" ? { toHour: entry.toHour } : {}),
      price: entry.price,
    };
  });
  const promos = value.promos.map((entry): Promo => {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      typeof entry.name !== "string" ||
      typeof entry.price !== "number" ||
      !Number.isFinite(entry.price)
    ) {
      throw new Error("The transaction has an invalid pricing promo.");
    }
    return { id: entry.id, name: entry.name, price: entry.price };
  });
  return {
    pricingTiers,
    promos,
    selectedPromoId:
      typeof value.selectedPromoId === "string"
        ? value.selectedPromoId
        : null,
  };
};

export const buildBillingReceipt = (
  input: BillingReceiptInput
): PrinterData => {
  const payment = calculateFinalPayment(
    {
      startTime: input.startTime,
      pricingTiers: input.pricingTiers,
      promos: input.promos,
      selectedPromoId: input.selectedPromoId,
      billingRuleSnapshot: { businessTimezone: input.billingTimezone },
    },
    input.durationSeconds
  );
  const productTotalAmount =
    input.productTotalAmount ??
    (input.productItems ?? []).reduce(
      (sum, item) => sum + item.lineTotal,
      0
    );

  return {
    cashierName: input.cashierName,
    paymentType: input.paymentType,
    customerName: input.customerName,
    peiceHour: calculateHourlyRate(
      input.pricingTiers,
      input.startTime,
      input.billingTimezone
    ),
    runningTimeSeconds: input.durationSeconds,
    totalAmount: (input.tableAmount ?? payment.amount) + productTotalAmount,
    roomName: "Meja Billiard",
    table: `Meja ${input.relayNumber}`,
    ...(input.productItems ? { productItems: input.productItems } : {}),
  };
};

export const buildBillingReceiptPreview = (
  input: Omit<BillingReceiptInput, "paymentType">
): PrinterData => ({
  ...buildBillingReceipt({ ...input, paymentType: "bb" }),
  isPreview: true,
});

export const printBillingReceipt = (input: BillingReceiptInput): void => {
  let receipt: PrinterData;
  try {
    receipt = buildBillingReceipt(input);
  } catch (error) {
    logger.error("[Printer] Could not prepare the billing receipt:", error);
    return;
  }

  void enqueuePrinterTask(async () => {
    await printerService(receipt);
    await printerService(receipt);
  }).catch((error) =>
    logger.error("[Printer] Could not print both billing receipt copies:", error)
  );
};

export const printUnpaidTableBillPreview = async (
  transactionId: string,
  principal: LocalPrincipal
): Promise<void> => {
  const cashierName =
    principal.role === "employee" ? principal.name : undefined;
  const transaction = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      ...(cashierName ? { cashierName } : {}),
    },
    select: {
      billingSessionId: true,
      cashierName: true,
      customerName: true,
      relayNumber: true,
      startTime: true,
      durationSeconds: true,
      totalAmount: true,
      pricingSnapshot: true,
      billingRuleSnapshot: true,
      paymentStatus: true,
    },
  });
  if (!transaction) {
    throw new BillingReceiptError(
      "TRANSACTION_NOT_FOUND",
      "Open Bill transaction was not found.",
      404
    );
  }
  if (transaction.paymentStatus !== "unpaid") {
    throw new BillingReceiptError(
      "BILL_NOT_UNPAID",
      "A temporary bill can only be printed before payment.",
      409
    );
  }

  const snapshot = parsePricingSnapshot(transaction.pricingSnapshot);
  const billingRule = isRecord(transaction.billingRuleSnapshot)
    ? transaction.billingRuleSnapshot
    : {};
  const cafeOrders = await getPendingTableCafeOrders([
    transaction.billingSessionId,
  ]);
  const productItems = cafeOrders.flatMap((order) => order.items);
  const productTotalAmount = cafeOrders.reduce(
    (sum, order) => sum + order.totalAmount,
    0
  );
  const preview = buildBillingReceiptPreview({
    cashierName: transaction.cashierName,
    customerName: transaction.customerName,
    relayNumber: transaction.relayNumber,
    startTime: transaction.startTime,
    durationSeconds: transaction.durationSeconds,
    pricingTiers: snapshot.pricingTiers,
    promos: snapshot.promos,
    selectedPromoId: snapshot.selectedPromoId,
    billingTimezone:
      typeof billingRule.businessTimezone === "string"
        ? billingRule.businessTimezone
        : BUSINESS_TIMEZONE,
    tableAmount: transaction.totalAmount.toNumber(),
    productItems,
    productTotalAmount,
  });

  await enqueuePrinterTask(() => printerService(preview));
};

export const printPaidOpenBillReceipt = async (
  transactionId: string,
  paymentType: PaymentMethodEnum
): Promise<void> => {
  const transaction = await prisma.transaction.findUnique({
    where: { id: transactionId },
    select: {
      id: true,
      billingSessionId: true,
      cashierName: true,
      customerName: true,
      relayNumber: true,
      startTime: true,
      durationSeconds: true,
      totalAmount: true,
      pricingSnapshot: true,
      billingRuleSnapshot: true,
      paymentStatus: true,
    },
  });
  if (!transaction || transaction.paymentStatus !== "paid") {
    throw new Error("A paid transaction is required before printing its receipt.");
  }
  const snapshot = parsePricingSnapshot(transaction.pricingSnapshot);
  const billingRule = isRecord(transaction.billingRuleSnapshot)
    ? transaction.billingRuleSnapshot
    : {};
  const cafeSales = await prisma.localProductSale.findMany({
    where: {
      billingSessionId: transaction.billingSessionId,
      payments: { some: {} },
    },
    include: { items: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const productItems = cafeSales.flatMap((sale) =>
    sale.items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      lineTotal: item.lineTotal.toNumber(),
    }))
  );
  const productTotalAmount = cafeSales.reduce(
    (sum, sale) => sum + sale.totalAmount.toNumber(),
    0
  );

  printBillingReceipt({
    cashierName: transaction.cashierName,
    paymentType,
    customerName: transaction.customerName,
    relayNumber: transaction.relayNumber,
    startTime: transaction.startTime,
    durationSeconds: transaction.durationSeconds,
    pricingTiers: snapshot.pricingTiers,
    promos: snapshot.promos,
    selectedPromoId: snapshot.selectedPromoId,
    billingTimezone:
      typeof billingRule.businessTimezone === "string"
        ? billingRule.businessTimezone
        : BUSINESS_TIMEZONE,
    tableAmount: transaction.totalAmount.toNumber(),
    productItems,
    productTotalAmount,
  });
};
