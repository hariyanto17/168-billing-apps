import { createHash } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import { PoolClient } from "pg";
import { pool } from "../db/pool";

type JsonRecord = Record<string, unknown>;

interface TransactionPayload extends JsonRecord {
  id: string;
  tableId: string;
  relayNumber: number;
  location: "vip2";
  cashierName: string;
  customerName: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  paymentType: "tunai" | "qris" | "bb";
  paymentOption: "now" | "later";
  paymentStatus: "unpaid" | "partial" | "paid";
  pricingType: "hourly" | "promo";
  totalAmount: number;
  pricingSnapshot: JsonRecord;
  billingRuleSnapshot: JsonRecord;
  createdAt: string;
  updatedAt: string;
  payments: JsonRecord[];
}

interface IncomingSyncEvent {
  eventId: string;
  organizationId: string;
  branchId: string;
  deviceId: string;
  sequence: number;
  eventType: "transaction.completed";
  schemaVersion: number;
  aggregateId: string;
  aggregateVersion: number;
  occurredAt: string;
  payload: { transaction: TransactionPayload };
}

interface SyncNodeIdentity {
  organization_id: string;
  branch_id: string;
  device_id: string;
  node_status: string;
  device_status: string;
}

export class SyncError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "SyncError";
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const paymentTypes = new Set(["tunai", "qris", "bb"]);
const paymentOptions = new Set(["now", "later"]);
const paymentStatuses = new Set(["unpaid", "partial", "paid"]);
const pricingTypes = new Set(["hourly", "promo"]);

const isRecord = (value: unknown): value is JsonRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isValidDate = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 64 &&
  Number.isFinite(Date.parse(value));

const isFiniteNonNegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const validatePayment = (value: unknown, transactionId: string): JsonRecord => {
  if (!isRecord(value)) {
    throw new SyncError("INVALID_EVENT", "A transaction payment is invalid.", 400);
  }
  if (
    typeof value.id !== "string" ||
    !uuidPattern.test(value.id) ||
    value.transactionId !== transactionId ||
    !paymentTypes.has(String(value.paymentType)) ||
    value.paymentType === "bb" ||
    !isFiniteNonNegative(value.amount) ||
    !isValidDate(value.createdAt)
  ) {
    throw new SyncError("INVALID_EVENT", "A transaction payment is invalid.", 400);
  }
  return {
    id: value.id,
    transactionId,
    paymentType: value.paymentType,
    amount: value.amount,
    createdAt: value.createdAt,
  };
};

const validateTransaction = (value: unknown, aggregateId: string): TransactionPayload => {
  if (!isRecord(value)) {
    throw new SyncError("INVALID_EVENT", "A synchronized transaction is invalid.", 400);
  }
  const start = isValidDate(value.startTime) ? Date.parse(value.startTime) : NaN;
  const end = isValidDate(value.endTime) ? Date.parse(value.endTime) : NaN;
  if (
    value.id !== aggregateId ||
    typeof value.id !== "string" ||
    !uuidPattern.test(value.id) ||
    typeof value.tableId !== "string" ||
    value.tableId.trim().length === 0 ||
    value.tableId.length > 120 ||
    !Number.isSafeInteger(value.relayNumber) ||
    Number(value.relayNumber) <= 0 ||
    value.location !== "vip2" ||
    typeof value.cashierName !== "string" ||
    value.cashierName.length > 200 ||
    typeof value.customerName !== "string" ||
    value.customerName.length > 200 ||
    !Number.isSafeInteger(value.durationSeconds) ||
    Number(value.durationSeconds) < 0 ||
    !paymentTypes.has(String(value.paymentType)) ||
    !paymentOptions.has(String(value.paymentOption)) ||
    !paymentStatuses.has(String(value.paymentStatus)) ||
    !pricingTypes.has(String(value.pricingType)) ||
    !isFiniteNonNegative(value.totalAmount) ||
    !isRecord(value.pricingSnapshot) ||
    !isRecord(value.billingRuleSnapshot) ||
    !Array.isArray(value.payments) ||
    value.payments.length > 100 ||
    !isValidDate(value.startTime) ||
    !isValidDate(value.endTime) ||
    end < start ||
    !isValidDate(value.createdAt) ||
    !isValidDate(value.updatedAt) ||
    (value.promoId !== null && value.promoId !== undefined && typeof value.promoId !== "string") ||
    (value.note !== null && value.note !== undefined && typeof value.note !== "string")
  ) {
    throw new SyncError("INVALID_EVENT", "A synchronized transaction is invalid.", 400);
  }
  return {
    ...value,
    id: value.id,
    tableId: value.tableId.trim(),
    relayNumber: Number(value.relayNumber),
    location: "vip2",
    cashierName: value.cashierName,
    customerName: value.customerName,
    startTime: value.startTime,
    endTime: value.endTime,
    durationSeconds: Number(value.durationSeconds),
    paymentType: value.paymentType as TransactionPayload["paymentType"],
    paymentOption: value.paymentOption as TransactionPayload["paymentOption"],
    paymentStatus: value.paymentStatus as TransactionPayload["paymentStatus"],
    pricingType: value.pricingType as TransactionPayload["pricingType"],
    totalAmount: value.totalAmount,
    pricingSnapshot: value.pricingSnapshot,
    billingRuleSnapshot: value.billingRuleSnapshot,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    payments: value.payments.map((payment) => validatePayment(payment, value.id as string)),
  };
};

const validateEvent = (value: unknown): IncomingSyncEvent => {
  if (!isRecord(value) || !isRecord(value.payload)) {
    throw new SyncError("INVALID_EVENT", "A synchronized event is invalid.", 400);
  }
  const transaction = validateTransaction(
    value.payload.transaction,
    typeof value.aggregateId === "string" ? value.aggregateId : ""
  );
  if (
    typeof value.eventId !== "string" ||
    !uuidPattern.test(value.eventId) ||
    typeof value.organizationId !== "string" ||
    !uuidPattern.test(value.organizationId) ||
    typeof value.branchId !== "string" ||
    !uuidPattern.test(value.branchId) ||
    typeof value.deviceId !== "string" ||
    !uuidPattern.test(value.deviceId) ||
    !Number.isSafeInteger(value.sequence) ||
    Number(value.sequence) <= 0 ||
    value.eventType !== "transaction.completed" ||
    value.schemaVersion !== 1 ||
    typeof value.aggregateId !== "string" ||
    !uuidPattern.test(value.aggregateId) ||
    !Number.isSafeInteger(value.aggregateVersion) ||
    Number(value.aggregateVersion) <= 0 ||
    !isValidDate(value.occurredAt)
  ) {
    throw new SyncError("INVALID_EVENT", "A synchronized event is invalid.", 400);
  }
  return {
    eventId: value.eventId,
    organizationId: value.organizationId,
    branchId: value.branchId,
    deviceId: value.deviceId,
    sequence: Number(value.sequence),
    eventType: "transaction.completed",
    schemaVersion: 1,
    aggregateId: value.aggregateId,
    aggregateVersion: Number(value.aggregateVersion),
    occurredAt: value.occurredAt,
    payload: { transaction },
  };
};

const assertSyncNode = async (
  client: PoolClient,
  syncNodeId: string
): Promise<SyncNodeIdentity> => {
  const result = await client.query<SyncNodeIdentity>(
    `SELECT b.organization_id, n.branch_id, d.id AS device_id,
            n.status AS node_status, d.status AS device_status
     FROM sync_nodes n
     JOIN branches b ON b.id = n.branch_id
     JOIN cashier_devices d
       ON d.branch_id = n.branch_id AND d.id = n.cashier_device_id
     WHERE n.id = $1
     FOR SHARE OF n, d`,
    [syncNodeId]
  );
  const identity = result.rows[0];
  if (!identity) {
    throw new SyncError("SYNC_NODE_UNAUTHORIZED", "The Local device is not registered.", 401);
  }
  if (identity.node_status !== "active" || identity.device_status !== "active") {
    throw new SyncError("SYNC_NODE_REVOKED", "The Local device is not authorized to sync.", 403);
  }
  return identity;
};

const persistTransaction = async (
  client: PoolClient,
  syncNodeId: string,
  identity: SyncNodeIdentity,
  event: IncomingSyncEvent
): Promise<void> => {
  if (
    event.organizationId !== identity.organization_id ||
    event.branchId !== identity.branch_id ||
    event.deviceId !== identity.device_id
  ) {
    throw new SyncError("SYNC_SCOPE_MISMATCH", "The event does not belong to this device branch.", 403);
  }

  const transaction = event.payload.transaction;
  const eventHash = createHash("sha256")
    .update(canonicalJson(event))
    .digest();
  const inserted = await client.query(
    `INSERT INTO cloud_sync_events (
       event_id, organization_id, branch_id, device_id, sync_node_id,
       sequence, event_type, schema_version, aggregate_id,
       aggregate_version, occurred_at, payload, payload_sha256
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING event_id`,
    [
      event.eventId,
      identity.organization_id,
      identity.branch_id,
      identity.device_id,
      syncNodeId,
      event.sequence,
      event.eventType,
      event.schemaVersion,
      event.aggregateId,
      event.aggregateVersion,
      event.occurredAt,
      JSON.stringify(event.payload),
      eventHash,
    ]
  );
  if (!inserted.rowCount) {
    const existing = await client.query<{
      sync_node_id: string;
      sequence: string;
      payload_sha256: Buffer;
    }>(
      `SELECT sync_node_id, sequence, payload_sha256
       FROM cloud_sync_events WHERE event_id = $1`,
      [event.eventId]
    );
    const prior = existing.rows[0];
    if (
      prior?.sync_node_id === syncNodeId &&
      Number(prior.sequence) === event.sequence &&
      prior.payload_sha256.equals(eventHash)
    ) {
      return;
    }
    throw new SyncError("EVENT_ID_CONFLICT", "The event ID was already used for different data.", 409);
  }

  const existingTransaction = await client.query<{
    organization_id: string;
    branch_id: string;
    device_id: string;
    sync_node_id: string;
    aggregate_version: string;
  }>(
    `SELECT organization_id, branch_id, device_id, sync_node_id,
            aggregate_version
     FROM cloud_transactions WHERE transaction_id = $1 FOR UPDATE`,
    [transaction.id]
  );
  const current = existingTransaction.rows[0];
  if (
    current &&
    (current.organization_id !== identity.organization_id ||
      current.branch_id !== identity.branch_id ||
      current.device_id !== identity.device_id ||
      current.sync_node_id !== syncNodeId)
  ) {
    throw new SyncError("TRANSACTION_SCOPE_CONFLICT", "The transaction is already assigned to another device.", 409);
  }
  if (
    current &&
    Number(current.aggregate_version) >= event.aggregateVersion
  ) {
    return;
  }

  await client.query(
    `INSERT INTO cloud_transactions (
       transaction_id, organization_id, branch_id, device_id, sync_node_id,
       event_id, aggregate_version, table_id, relay_number, location,
       cashier_name, customer_name, start_time, end_time, duration_seconds,
       payment_type, payment_option, payment_status, pricing_type, promo_id,
       total_amount, pricing_snapshot, billing_rule_snapshot, payments, note,
       source_created_at, source_updated_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
       $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27
     )
     ON CONFLICT (transaction_id) DO UPDATE SET
       event_id = EXCLUDED.event_id,
       aggregate_version = EXCLUDED.aggregate_version,
       table_id = EXCLUDED.table_id,
       relay_number = EXCLUDED.relay_number,
       cashier_name = EXCLUDED.cashier_name,
       customer_name = EXCLUDED.customer_name,
       start_time = EXCLUDED.start_time,
       end_time = EXCLUDED.end_time,
       duration_seconds = EXCLUDED.duration_seconds,
       payment_type = EXCLUDED.payment_type,
       payment_option = EXCLUDED.payment_option,
       payment_status = EXCLUDED.payment_status,
       pricing_type = EXCLUDED.pricing_type,
       promo_id = EXCLUDED.promo_id,
       total_amount = EXCLUDED.total_amount,
       pricing_snapshot = EXCLUDED.pricing_snapshot,
       billing_rule_snapshot = EXCLUDED.billing_rule_snapshot,
       payments = EXCLUDED.payments,
       note = EXCLUDED.note,
       source_created_at = EXCLUDED.source_created_at,
       source_updated_at = EXCLUDED.source_updated_at,
       received_at = NOW()
     WHERE cloud_transactions.aggregate_version < EXCLUDED.aggregate_version`,
    [
      transaction.id,
      identity.organization_id,
      identity.branch_id,
      identity.device_id,
      syncNodeId,
      event.eventId,
      event.aggregateVersion,
      transaction.tableId,
      transaction.relayNumber,
      transaction.location,
      transaction.cashierName,
      transaction.customerName,
      transaction.startTime,
      transaction.endTime,
      transaction.durationSeconds,
      transaction.paymentType,
      transaction.paymentOption,
      transaction.paymentStatus,
      transaction.pricingType,
      transaction.promoId ?? null,
      transaction.totalAmount,
      JSON.stringify(transaction.pricingSnapshot),
      JSON.stringify(transaction.billingRuleSnapshot),
      JSON.stringify(transaction.payments),
      transaction.note ?? null,
      transaction.createdAt,
      transaction.updatedAt,
    ]
  );
};

export const ingestTransactionEvents = async (
  syncNodeId: string,
  input: unknown
): Promise<{ acknowledged: string[]; acknowledgedAt: string }> => {
  if (!Array.isArray(input) || input.length === 0 || input.length > 50) {
    throw new SyncError("INVALID_BATCH", "A batch must contain between 1 and 50 events.", 400);
  }
  const events = input.map(validateEvent);
  const eventIds = new Set(events.map((event) => event.eventId));
  if (eventIds.size !== events.length) {
    throw new SyncError("DUPLICATE_BATCH_EVENT", "A batch cannot repeat an event ID.", 400);
  }
  const sequences = new Set(events.map((event) => event.sequence));
  if (sequences.size !== events.length) {
    throw new SyncError("DUPLICATE_BATCH_SEQUENCE", "A batch cannot repeat an event sequence.", 400);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const identity = await assertSyncNode(client, syncNodeId);
    for (const event of events) {
      await persistTransaction(client, syncNodeId, identity, event);
    }
    await client.query("COMMIT");
    return {
      acknowledged: events.map((event) => event.eventId),
      acknowledgedAt: new Date().toISOString(),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    if (error instanceof SyncError) throw error;
    if (
      isRecord(error) &&
      error.code === "23505"
    ) {
      throw new SyncError("SYNC_SEQUENCE_CONFLICT", "A sequence or transaction version was already used.", 409);
    }
    throw error;
  } finally {
    client.release();
  }
};

export const getCloudSalesReport = async (
  organizationId: string,
  branchId: string | null,
  from: Date,
  to: Date
) => {
  if (branchId) {
    const branch = await pool.query(
      `SELECT 1 FROM branches
       WHERE id = $1 AND organization_id = $2`,
      [branchId, organizationId]
    );
    if (!branch.rowCount) {
      throw new SyncError("BRANCH_NOT_FOUND", "The requested branch is not in this organization.", 404);
    }
  }
  const result = await pool.query(
    `SELECT transaction_id AS id, branch_id AS "branchId",
            table_id AS "tableId", relay_number AS "relayNumber",
            cashier_name AS "cashierName", customer_name AS "customerName",
            start_time AS "startTime", end_time AS "endTime",
            duration_seconds AS "durationSeconds", payment_type AS "paymentType",
            payment_option AS "paymentOption", payment_status AS "paymentStatus",
            pricing_type AS "pricingType", promo_id AS "promoId",
            total_amount::float8 AS "totalAmount", payments,
            source_created_at AS "createdAt", received_at AS "syncedAt"
     FROM cloud_transactions
     WHERE organization_id = $1
       AND ($2::uuid IS NULL OR branch_id = $2)
       AND end_time >= $3 AND end_time < $4
     ORDER BY end_time DESC`,
    [organizationId, branchId, from, to]
  );
  const totals = await pool.query(
    `SELECT COUNT(*)::integer AS "transactionCount",
            COALESCE(SUM(t.total_amount), 0)::float8 AS "grossSales",
            COUNT(*) FILTER (
              WHERE t.payment_status IN ('unpaid', 'partial')
            )::integer AS "unpaidCount",
            COALESCE(
              SUM(GREATEST(t.total_amount - paid.amount, 0))
                FILTER (WHERE t.payment_status IN ('unpaid', 'partial')),
              0
            )::float8 AS "unpaidAmount"
     FROM cloud_transactions t
     CROSS JOIN LATERAL (
       SELECT COALESCE(
         SUM((payment->>'amount')::numeric), 0
       ) AS amount
       FROM jsonb_array_elements(t.payments) AS item(payment)
     ) paid
     WHERE t.organization_id = $1
       AND ($2::uuid IS NULL OR t.branch_id = $2)
       AND t.end_time >= $3 AND t.end_time < $4`,
    [organizationId, branchId, from, to]
  );
  return {
    transactions: result.rows,
    summary: totals.rows[0],
    from: from.toISOString(),
    to: to.toISOString(),
  };
};
