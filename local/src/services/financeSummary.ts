import { allocateProductPayment } from "../../../shared/utils/finance";
import type { LocalPrincipal } from "./authService";
import { BUSINESS_TIMEZONE } from "../config/constants";
import { prisma } from "../db/prisma";
import { getLocalProductSales } from "./productSales";
import {
  enqueuePrinterTask,
  printerDailyFinanceSummaryService,
} from "./printer";
import type { DailyFinanceSummaryPrintData } from "../utils/interface";

type Payment = {
  paymentType: string;
  amount: number;
};

type TablePaymentSource = {
  paymentType: string;
  totalAmount: number;
  payments: Payment[];
};

type ProductPaymentSource = {
  payments: Payment[];
  items: Array<{ categoryName?: string; lineTotal: number }>;
};

type FinanceSummaryAmounts = Pick<
  DailyFinanceSummaryPrintData,
  "meja" | "alcohol" | "produk" | "total"
>;

export class FinanceSummaryError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "FinanceSummaryError";
  }
}

const dateTimeParts = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const getParts = (date: Date): Record<string, number> =>
  Object.fromEntries(
    dateTimeParts
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );

const toBusinessTime = (dateKey: string, hour: number): Date => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const naiveUtc = Date.UTC(year, month - 1, day, hour);
  const zonedParts = getParts(new Date(naiveUtc));
  const representedAsUtc = Date.UTC(
    zonedParts.year,
    zonedParts.month - 1,
    zonedParts.day,
    zonedParts.hour,
    zonedParts.minute,
    zonedParts.second
  );
  return new Date(naiveUtc - (representedAsUtc - naiveUtc));
};

export const getFinanceBusinessDayRange = (
  dateKey: string
): { start: Date; end: Date } => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new FinanceSummaryError(
      "INVALID_REPORT_DATE",
      "Report date must use YYYY-MM-DD format.",
      400
    );
  }
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dateKey
  ) {
    throw new FinanceSummaryError(
      "INVALID_REPORT_DATE",
      "Report date is invalid.",
      400
    );
  }
  const nextDate = new Date(date);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return {
    start: toBusinessTime(dateKey, 4),
    end: toBusinessTime(nextDate.toISOString().slice(0, 10), 4),
  };
};

const formatDateLabel = (dateKey: string): string =>
  new Date(`${dateKey}T12:00:00.000Z`).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });

export const aggregateFinanceSummary = (
  tableTransactions: readonly TablePaymentSource[],
  productSales: readonly ProductPaymentSource[]
): FinanceSummaryAmounts => {
  const cents = {
    meja: { tunai: 0, transfer: 0 },
    alcohol: { tunai: 0, transfer: 0 },
    produk: { tunai: 0, transfer: 0 },
    total: 0,
  };

  const addCents = (
    category: "meja" | "alcohol" | "produk",
    paymentType: "tunai" | "transfer",
    amount: number
  ) => {
    cents[category][paymentType] += Math.round(amount * 100);
  };

  for (const transaction of tableTransactions) {
    const payments =
      transaction.payments.length > 0
        ? transaction.payments
        : [
            {
              paymentType: transaction.paymentType,
              amount: transaction.totalAmount,
            },
          ];
    for (const payment of payments) {
      if (
        payment.paymentType !== "tunai" &&
        payment.paymentType !== "transfer"
      ) {
        continue;
      }
      addCents("meja", payment.paymentType, payment.amount);
      cents.total += Math.round(payment.amount * 100);
    }
  }

  for (const sale of productSales) {
    for (const payment of sale.payments) {
      if (
        payment.paymentType !== "tunai" &&
        payment.paymentType !== "transfer"
      ) {
        continue;
      }
      const paymentAmount = Math.round(payment.amount);
      const alcoholAmount = Math.round(
        allocateProductPayment(paymentAmount, sale.items).alcohol
      );
      addCents("alcohol", payment.paymentType, alcoholAmount);
      addCents("produk", payment.paymentType, paymentAmount - alcoholAmount);
      cents.total += paymentAmount * 100;
    }
  }

  return {
    meja: {
      tunai: cents.meja.tunai / 100,
      transfer: cents.meja.transfer / 100,
    },
    alcohol: {
      tunai: cents.alcohol.tunai / 100,
      transfer: cents.alcohol.transfer / 100,
    },
    produk: {
      tunai: cents.produk.tunai / 100,
      transfer: cents.produk.transfer / 100,
    },
    total: cents.total / 100,
  };
};

export const printFinanceDailySummary = async (
  principal: LocalPrincipal,
  dateKey: string
): Promise<DailyFinanceSummaryPrintData> => {
  const { start, end } = getFinanceBusinessDayRange(dateKey);
  const cashierName =
    principal.role === "employee" ? principal.name : undefined;
  const [transactions, sales] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        paymentStatus: "paid",
        endTime: { gte: start, lt: end },
        ...(cashierName ? { cashierName } : {}),
      },
      select: {
        paymentType: true,
        totalAmount: true,
        payments: { select: { paymentType: true, amount: true } },
      },
    }),
    getLocalProductSales(start, end, cashierName),
  ]);
  const amountSummary = aggregateFinanceSummary(
    transactions.map((transaction) => ({
      paymentType: transaction.paymentType,
      totalAmount: transaction.totalAmount.toNumber(),
      payments: transaction.payments.map((payment) => ({
        paymentType: payment.paymentType,
        amount: payment.amount.toNumber(),
      })),
    })),
    sales.map((sale) => ({
      payments: sale.payments.map((payment) => ({
        paymentType: payment.paymentType,
        amount: Number(payment.amount),
      })),
      items: sale.items.map((item) => ({
        categoryName: item.categoryName,
        lineTotal: Number(item.lineTotal),
      })),
    }))
  );
  const summary: DailyFinanceSummaryPrintData = {
    ...amountSummary,
    dateLabel: formatDateLabel(dateKey),
    cashierName: cashierName ?? "Semua Kasir",
  };
  await enqueuePrinterTask(() => printerDailyFinanceSummaryService(summary));
  return summary;
};
