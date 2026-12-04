import { randomUUID } from "crypto";
import { Request, Response, Router } from "express";
import { Pool } from "pg";
import { pool } from "../db/pool";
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
  database: Pick<Pool, "query">,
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
  const result = await database.query(
    `SELECT t.id, t.cashier_name AS "cashierName",
            t.customer_name AS "customerName",
            t.relay_number AS switch, t.start_time AS "startTime",
            t.end_time AS "endTime", t.duration_seconds AS "durationSeconds",
            t.payment_type AS "paymentType",
            t.payment_option AS "paymentOption",
            t.payment_status AS "paymentStatus",
            t.pricing_type AS "pricingType", t.location,
            t.promo_id AS "promoId", t.table_id AS "tableId",
            t.total_amount::float8 AS "totalAmount", t.note,
            t.created_at AS "createdAt", t.updated_at AS "updatedAt",
            COALESCE(
              jsonb_agg(
                jsonb_build_object(
                  'id', p.id,
                  'transactionId', p.transaction_id,
                  'paymentType', p.payment_type,
                  'amount', p.amount::float8,
                  'createdAt', p.created_at
                ) ORDER BY p.created_at
              ) FILTER (WHERE p.id IS NOT NULL),
              '[]'::jsonb
            ) AS payments
     FROM transactions t
     LEFT JOIN payments p ON p.transaction_id = t.id
     WHERE (t.branch_id IS NULL OR t.branch_id = $1)
       AND ($2::timestamptz IS NULL OR t.end_time >= $2)
       AND ($3::timestamptz IS NULL OR t.end_time < $3)
       AND ($4::text IS NULL OR t.cashier_name = $4)
       AND ($5::text IS NULL OR t.payment_status = $5)
       AND (
         $6::text IS NULL OR EXISTS (
           SELECT 1 FROM transaction_outbox o
           WHERE o.aggregate_id = t.id
             AND o.sync_status <> 'acknowledged'
         )
       )
       AND ($7::uuid IS NULL OR t.id = $7)
     GROUP BY t.id
     ORDER BY t.end_time DESC
     LIMIT 2000`,
    [
      principal.branchId,
      options.startDate,
      options.endDate,
      principal.role === "employee"
        ? principal.name
        : options.cashierName,
      options.paymentStatus,
      options.syncStatus,
      options.transactionId,
    ]
  );
  return result.rows;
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

  const client = await pool.connect();
  let transactionOpen = false;
  let changed = false;
  try {
    await client.query("BEGIN");
    transactionOpen = true;
    const found = await client.query<{
      id: string;
      total_amount: string;
      payment_status: "unpaid" | "partial" | "paid";
      customer_name: string;
      payment_type: "tunai" | "qris" | "bb";
    }>(
      `SELECT t.id, t.total_amount::text AS total_amount,
              t.payment_status, t.customer_name, t.payment_type
       FROM transactions t
       WHERE t.id = $1
         AND (t.branch_id IS NULL OR t.branch_id = $2)
         AND ($3::text IS NULL OR t.cashier_name = $3)
       FOR UPDATE OF t`,
      [
        transactionId,
        principal.branchId,
        principal.role === "employee" ? principal.name : null,
      ]
    );
    const transaction = found.rows[0];
    if (!transaction) {
      throw new TransactionRouteError(
        "TRANSACTION_NOT_FOUND",
        "Transaction was not found.",
        404
      );
    }

    const paidResult = await client.query<{ paid_amount: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS paid_amount
       FROM payments WHERE transaction_id = $1`,
      [transactionId]
    );
    const totalCents = Math.round(Number(transaction.total_amount) * 100);
    const paidCents = Math.round(Number(paidResult.rows[0].paid_amount) * 100);
    const dueCents = Math.max(0, totalCents - paidCents);
    if (transaction.payment_status !== "paid" && dueCents <= 0) {
      throw new TransactionRouteError(
        "PAYMENT_STATE_INVALID",
        "The unpaid transaction has no remaining balance.",
        409
      );
    }
    if (mode === "single" && transaction.payment_status !== "paid" && paymentType) {
      await client.query(
        `INSERT INTO payments (id, transaction_id, payment_type, amount)
         VALUES ($1, $2, $3, $4)`,
        [randomUUID(), transactionId, paymentType, dueCents / 100]
      );
      changed = true;
    } else if (mode === "split" && transaction.payment_status !== "paid") {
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
      for (const payment of splitPayments) {
        await client.query(
          `INSERT INTO payments (id, transaction_id, payment_type, amount)
           VALUES ($1, $2, $3, $4)`,
          [randomUUID(), transactionId, payment.paymentType, payment.amount]
        );
      }
      changed = true;
    }

    const nextCustomerName = customerName ?? transaction.customer_name;
    if (changed || nextCustomerName !== transaction.customer_name) {
      await client.query(
        `UPDATE transactions
         SET customer_name = $2,
             payment_type = CASE WHEN $3::text IS NULL THEN payment_type ELSE $3 END,
             payment_status = CASE
               WHEN $4::boolean AND payment_status <> 'paid' THEN 'paid'
               ELSE payment_status
             END,
             updated_at = NOW()
         WHERE id = $1`,
        [
          transactionId,
          nextCustomerName,
          mode === "single"
            ? paymentType ?? null
            : changed
              ? splitPayments[0].paymentType
              : null,
          changed,
        ]
      );
      await enqueueTransactionSnapshot(client, transactionId);
      changed = true;
    }
    await client.query("COMMIT");
    transactionOpen = false;

    const rows = await getTransactions(pool, principal, {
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
    if (transactionOpen) await client.query("ROLLBACK");
    sendMutationError(response, error);
  } finally {
    client.release();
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
      const rows = await getTransactions(pool, principal, {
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
  "/transactions/unpaid",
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
      const rows = await getTransactions(pool, principal, {
        startDate: null,
        endDate: null,
        cashierName: null,
        paymentStatus: "unpaid",
        syncStatus: null,
        transactionId: null,
      });
      response.json({
        status: "success",
        message: "Unpaid Local transactions loaded.",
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
      const rows = await getTransactions(pool, principal, {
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
      const rows = await getTransactions(pool, principal, {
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
