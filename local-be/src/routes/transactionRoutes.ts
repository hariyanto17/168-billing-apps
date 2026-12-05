import { randomUUID } from "crypto";
import { Request, Response, Router } from "express";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import {
  requireLocalAuth,
  requireLocalPermission,
} from "../middleware/auth";
import {
  AuthError,
  authorizeLocalAction,
  LocalPrincipal,
} from "../services/authService";
import { enqueueTransactionSnapshot } from "../services/transactionOutbox";

const router = Router();
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class TransactionRouteError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
  }
}

const queryValue = (request: Request, name: string): string | undefined => {
  const value = request.query[name];
  return typeof value === "string" ? value : undefined;
};

const parseRangeDate = (
  value: string | undefined,
  endExclusive: boolean
): Date | null => {
  if (!value) return null;
  if (value.length > 64) throw new Error("INVALID_DATE_RANGE");
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("INVALID_DATE_RANGE");
  if (dateOnly && endExclusive) date.setUTCDate(date.getUTCDate() + 1);
  return date;
};

const ensureTransactionReadAccess = async (
  principal: LocalPrincipal,
  response: Response
): Promise<boolean> => {
  if (await authorizeLocalAction(principal, "reports:read")) return true;
  if (principal.role === "employee") return true;
  response.status(403).json({
    status: "error",
    code: "FORBIDDEN",
    message: "This operation is not allowed by the current Local authorization.",
    data: null,
    meta: {},
  });
  return false;
};

const getTransactions = async (
  principal: LocalPrincipal,
  options: {
    startDate: Date | null;
    endDate: Date | null;
    cashierName: string | null;
    paymentStatus: string | null;
    syncStatus: string | null;
    transactionId: string | null;
  }
) => {
  const where: Prisma.TransactionWhereInput = {};
  if (principal.branchId) {
    where.OR = [{ branchId: null }, { branchId: principal.branchId }];
  } else {
    where.branchId = null;
  }
  if (options.startDate || options.endDate) {
    where.endTime = {
      ...(options.startDate ? { gte: options.startDate } : {}),
      ...(options.endDate ? { lt: options.endDate } : {}),
    };
  }
  const cashierName =
    principal.role === "employee" ? principal.name : options.cashierName;
  if (cashierName !== null) where.cashierName = cashierName;
  if (options.paymentStatus !== null) {
    where.paymentStatus = options.paymentStatus;
  }
  if (options.transactionId !== null) where.id = options.transactionId;
  if (options.syncStatus !== null) {
    const unsynced = await prisma.transactionOutbox.findMany({
      where: { syncStatus: { not: "acknowledged" } },
      select: { aggregateId: true },
      distinct: ["aggregateId"],
    });
    if (!unsynced.length) return [];
    where.id = { in: unsynced.map((row) => row.aggregateId) };
  }
  const transactions = await prisma.transaction.findMany({
    where,
    include: {
      payments: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { endTime: "desc" },
    take: 2000,
  });
  return transactions.map((transaction) => ({
    id: transaction.id,
    cashierName: transaction.cashierName,
    customerName: transaction.customerName,
    switch: transaction.relayNumber,
    startTime: transaction.startTime,
    endTime: transaction.endTime,
    durationSeconds: transaction.durationSeconds,
    paymentType: transaction.paymentType,
    paymentOption: transaction.paymentOption,
    paymentStatus: transaction.paymentStatus,
    pricingType: transaction.pricingType,
    location: transaction.location,
    promoId: transaction.promoId,
    tableId: transaction.tableId,
    totalAmount: transaction.totalAmount.toNumber(),
    note: transaction.note,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
    payments: transaction.payments.map((payment) => ({
      id: payment.id,
      transactionId: payment.transactionId,
      paymentType: payment.paymentType,
      amount: payment.amount.toNumber(),
      createdAt: payment.createdAt,
    })),
  }));
};

const sendQueryError = (response: Response, error: unknown): void => {
  const invalidRange =
    error instanceof Error && error.message === "INVALID_DATE_RANGE";
  if (invalidRange) {
    response.status(400).json({
      status: "error",
      code: "INVALID_DATE_RANGE",
      message: "Transaction date filters are invalid.",
      data: null,
      meta: {},
    });
    return;
  }
  const authError =
    error instanceof AuthError
      ? error
      : new AuthError(
          "TRANSACTION_UNAVAILABLE",
          "Local transactions are unavailable.",
          503
        );
  if (!(error instanceof AuthError)) {
    console.error(
      `[Transactions] Local query failed (${error instanceof Error ? error.name : "unknown"}).`
    );
  }
  response.status(authError.httpStatus).json({
    status: "error",
    code: authError.code,
    message: authError.message,
    data: null,
    meta: {},
  });
};

const sendMutationError = (response: Response, error: unknown): void => {
  if (error instanceof TransactionRouteError) {
    response.status(error.httpStatus).json({
      status: "error",
      code: error.code,
      message: error.message,
      data: null,
      meta: {},
    });
    return;
  }
  sendQueryError(response, error);
};

const isPaymentMethod = (value: unknown): value is "tunai" | "qris" =>
  value === "tunai" || value === "qris";

const parseCustomerName = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > 200) {
    throw new TransactionRouteError(
      "INVALID_CUSTOMER_NAME",
      "Customer name must be a string of at most 200 characters.",
      400
    );
  }
  return value.trim();
};

const parsePaymentAmount = (value: unknown): number => {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 1_000_000_000
  ) {
    throw new TransactionRouteError(
      "INVALID_PAYMENT_AMOUNT",
      "Payment amounts must be positive finite numbers.",
      400
    );
  }
  return Math.round(value * 100) / 100;
};

const runPaymentMutation = async (
  request: Request,
  response: Response,
  mode: "single" | "split"
): Promise<void> => {
  const transactionId = request.params.transactionId;
  if (typeof transactionId !== "string" || !uuidPattern.test(transactionId)) {
    response.status(400).json({
      status: "error",
      code: "INVALID_TRANSACTION_ID",
      message: "Transaction ID must be a UUID.",
      data: null,
      meta: {},
    });
    return;
  }
  const principal = request.localPrincipal;
  if (!principal) {
    response.status(401).json({
      status: "error",
      code: "UNAUTHORIZED",
      message: "A Local session is required.",
      data: null,
      meta: {},
    });
    return;
  }

  const customerName = parseCustomerName(request.body?.customerName);
  let paymentType: "tunai" | "qris" | undefined;
  let splitPayments: Array<{ paymentType: "tunai" | "qris"; amount: number }> = [];
  if (mode === "single") {
    const suppliedPaymentType = request.body?.paymentType;
    if (suppliedPaymentType !== undefined) {
      if (!isPaymentMethod(suppliedPaymentType)) {
        throw new TransactionRouteError(
          "INVALID_PAYMENT_TYPE",
          "Payment type must be tunai or qris.",
          400
        );
      }
      paymentType = suppliedPaymentType;
    }
    if (paymentType === undefined && customerName === undefined) {
      throw new TransactionRouteError(
        "INVALID_PAYMENT_UPDATE",
        "A payment type or customer name is required.",
        400
      );
    }
  } else {
    const values: unknown = request.body?.payments;
    if (!Array.isArray(values) || values.length < 1 || values.length > 10) {
      throw new TransactionRouteError(
        "INVALID_SPLIT_PAYMENT",
        "Split payment must contain between 1 and 10 payments.",
        400
      );
    }
    splitPayments = values.map((value) => {
      if (
        !value ||
        typeof value !== "object" ||
        !isPaymentMethod((value as Record<string, unknown>).paymentType)
      ) {
        throw new TransactionRouteError(
          "INVALID_SPLIT_PAYMENT",
          "Each split payment must use tunai or qris.",
          400
        );
      }
      const item = value as Record<string, unknown>;
      return {
        paymentType: item.paymentType as "tunai" | "qris",
        amount: parsePaymentAmount(item.amount),
      };
    });
  }

  let changed = false;
  try {
    await prisma.$transaction(async (client) => {
      const cashierName =
        principal.role === "employee" ? principal.name : null;
      await client.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM transactions
        WHERE id = ${transactionId}::uuid
          AND (branch_id IS NULL OR branch_id = ${principal.branchId}::uuid)
          AND (${cashierName}::text IS NULL OR cashier_name = ${cashierName}::text)
        FOR UPDATE
      `;
      const transaction = await client.transaction.findFirst({
        where: {
          id: transactionId,
          ...(principal.branchId
            ? { OR: [{ branchId: null }, { branchId: principal.branchId }] }
            : { branchId: null }),
          ...(cashierName === null ? {} : { cashierName }),
        },
        select: {
          id: true,
          totalAmount: true,
          paymentStatus: true,
          customerName: true,
          paymentType: true,
        },
      });
      if (!transaction) {
        throw new TransactionRouteError(
          "TRANSACTION_NOT_FOUND",
          "Transaction was not found.",
          404
        );
      }

      const paidResult = await client.payment.aggregate({
        where: { transactionId },
        _sum: { amount: true },
      });
      const totalCents = Math.round(transaction.totalAmount.toNumber() * 100);
      const paidCents = Math.round(
        (paidResult._sum.amount?.toNumber() ?? 0) * 100
      );
      const dueCents = Math.max(0, totalCents - paidCents);
      if (transaction.paymentStatus !== "paid" && dueCents <= 0) {
        throw new TransactionRouteError(
          "PAYMENT_STATE_INVALID",
          "The open-bill transaction has no remaining balance.",
          409
        );
      }
      if (
        mode === "single" &&
        transaction.paymentStatus !== "paid" &&
        paymentType
      ) {
        await client.payment.create({
          data: {
            id: randomUUID(),
            transactionId,
            paymentType,
            amount: dueCents / 100,
          },
        });
        changed = true;
      } else if (mode === "split" && transaction.paymentStatus !== "paid") {
        const splitTotal = splitPayments.reduce(
          (sum, payment) => sum + Math.round(payment.amount * 100),
          0
        );
        if (splitTotal !== dueCents) {
          throw new TransactionRouteError(
            "SPLIT_PAYMENT_TOTAL_MISMATCH",
            "Split payment amounts must equal the remaining transaction balance.",
            400
          );
        }
        await client.payment.createMany({
          data: splitPayments.map((payment) => ({
            id: randomUUID(),
            transactionId,
            paymentType: payment.paymentType,
            amount: payment.amount,
          })),
        });
        changed = true;
      }

      const nextCustomerName = customerName ?? transaction.customerName;
      if (changed || nextCustomerName !== transaction.customerName) {
        const nextPaymentType =
          mode === "single"
            ? paymentType
            : changed
              ? splitPayments[0].paymentType
              : undefined;
        await client.transaction.update({
          where: { id: transactionId },
          data: {
            customerName: nextCustomerName,
            ...(nextPaymentType ? { paymentType: nextPaymentType } : {}),
            ...(changed ? { paymentStatus: "paid" } : {}),
            updatedAt: new Date(),
          },
        });
        await enqueueTransactionSnapshot(client, transactionId);
        changed = true;
      }
    });

    const rows = await getTransactions(principal, {
      startDate: null,
      endDate: null,
      cashierName: null,
      paymentStatus: null,
      syncStatus: null,
      transactionId,
    });
    response.json({
      status: "success",
      message: mode === "split" ? "Split payment processed." : "Transaction updated.",
      data: rows[0] ?? null,
      meta: {},
    });
  } catch (error) {
    sendMutationError(response, error);
  }
};

router.get(
  "/transactions",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal || !(await ensureTransactionReadAccess(principal, response))) {
        return;
      }
      const rows = await getTransactions(principal, {
        startDate: parseRangeDate(queryValue(request, "startDate"), false),
        endDate: parseRangeDate(queryValue(request, "endDate"), true),
        cashierName:
          queryValue(request, "userName") ??
          queryValue(request, "createBy") ??
          null,
        paymentStatus: null,
        syncStatus: null,
        transactionId: null,
      });
      response.json({
        status: "success",
        message: "Local transactions loaded.",
        data: rows,
        meta: {},
      });
    } catch (error) {
      sendQueryError(response, error);
    }
  }
);

router.get(
  ["/transactions/open-bills", "/transactions/unpaid"],
  requireLocalAuth,
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal || !(await authorizeLocalAction(principal, "transaction:resolve"))) {
        response.status(403).json({
          status: "error",
          code: "FORBIDDEN",
          message: "This operation is not allowed by the current Local authorization.",
          data: null,
          meta: {},
        });
        return;
      }
      const rows = await getTransactions(principal, {
        startDate: null,
        endDate: null,
        cashierName: null,
        paymentStatus: "unpaid",
        syncStatus: null,
        transactionId: null,
      });
      response.json({
        status: "success",
        message: "Local open-bill transactions loaded.",
        data: rows,
        meta: {},
      });
    } catch (error) {
      sendQueryError(response, error);
    }
  }
);

router.get(
  "/transactions/unsynced",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal || !(await ensureTransactionReadAccess(principal, response))) {
        return;
      }
      const rows = await getTransactions(principal, {
        startDate: null,
        endDate: null,
        cashierName: null,
        paymentStatus: null,
        syncStatus: "pending",
        transactionId: null,
      });
      response.json({
        status: "success",
        message: "Unsynchronized Local transactions loaded.",
        data: rows,
        meta: {},
      });
    } catch (error) {
      sendQueryError(response, error);
    }
  }
);

router.get(
  "/transactions/:transactionId",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    const transactionId = request.params.transactionId;
    if (typeof transactionId !== "string" || !uuidPattern.test(transactionId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_TRANSACTION_ID",
        message: "Transaction ID must be a UUID.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      const principal = request.localPrincipal;
      if (!principal || !(await ensureTransactionReadAccess(principal, response))) {
        return;
      }
      const rows = await getTransactions(principal, {
        startDate: null,
        endDate: null,
        cashierName: null,
        paymentStatus: null,
        syncStatus: null,
        transactionId,
      });
      if (!rows.length) {
        response.status(404).json({
          status: "error",
          code: "TRANSACTION_NOT_FOUND",
          message: "Transaction was not found.",
          data: null,
          meta: {},
        });
        return;
      }
      response.json({
        status: "success",
        message: "Local transaction loaded.",
        data: rows[0],
        meta: {},
      });
    } catch (error) {
      sendQueryError(response, error);
    }
  }
);

router.patch(
  "/transactions/:transactionId/payment",
  requireLocalAuth,
  requireLocalPermission("transaction:resolve"),
  (request: Request, response: Response) => {
    void runPaymentMutation(request, response, "single").catch((error: unknown) =>
      sendMutationError(response, error)
    );
  }
);

router.post(
  "/transactions/:transactionId/split-payment",
  requireLocalAuth,
  requireLocalPermission("transaction:resolve"),
  (request: Request, response: Response) => {
    void runPaymentMutation(request, response, "split").catch((error: unknown) =>
      sendMutationError(response, error)
    );
  }
);

export default router;
