import { createHash } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";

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
  promoId: string | null;
  note?: string | null;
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
    promoId: typeof value.promoId === "string" ? value.promoId : null,
    note: typeof value.note === "string" ? value.note : null,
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
  client: Prisma.TransactionClient,
  syncNodeId: string
): Promise<SyncNodeIdentity> => {
  // Keep the node and device rows stable while this batch is authorized and written.
  const [identity] = await client.$queryRaw<SyncNodeIdentity[]>`
    SELECT b.organization_id, n.branch_id, d.id AS device_id,
           n.status AS node_status, d.status AS device_status
    FROM sync_nodes n
    JOIN branches b ON b.id = n.branch_id
    JOIN cashier_devices d
      ON d.branch_id = n.branch_id AND d.id = n.cashier_device_id
    WHERE n.id = ${syncNodeId}::uuid
    FOR SHARE OF n, d
  `;
  if (!identity) {
    throw new SyncError("SYNC_NODE_UNAUTHORIZED", "The Local device is not registered.", 401);
  }
  if (identity.node_status !== "active" || identity.device_status !== "active") {
    throw new SyncError("SYNC_NODE_REVOKED", "The Local device is not authorized to sync.", 403);
  }
  return identity;
};

const persistTransaction = async (
  client: Prisma.TransactionClient,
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
  // Advisory locking covers the no-row-yet case for idempotent event insertion.
  await client.$queryRaw<Array<{ pg_advisory_xact_lock: string }>>`
    SELECT pg_advisory_xact_lock(hashtextextended(${event.eventId}, 0))::text AS pg_advisory_xact_lock
  `;
  const prior = await client.cloudSyncEvent.findUnique({
    where: { eventId: event.eventId },
  });
  if (prior) {
    if (
      prior.syncNodeId === syncNodeId &&
      prior.sequence === BigInt(event.sequence) &&
      Buffer.from(prior.payloadSha256).equals(eventHash)
    ) {
      return;
    } else {
      throw new SyncError(
        "EVENT_ID_CONFLICT",
        "The event ID was already used for different data.",
        409
      );
    }
  }
  await client.cloudSyncEvent.create({
    data: {
      eventId: event.eventId,
      organizationId: identity.organization_id,
      branchId: identity.branch_id,
      deviceId: identity.device_id,
      syncNodeId,
      sequence: BigInt(event.sequence),
      eventType: event.eventType,
      schemaVersion: event.schemaVersion,
      aggregateId: event.aggregateId,
      aggregateVersion: BigInt(event.aggregateVersion),
      occurredAt: new Date(event.occurredAt),
      payload: event.payload as Prisma.InputJsonValue,
      payloadSha256: eventHash,
    },
  });

  // Advisory locking serializes version checks even before the transaction row exists.
  await client.$queryRaw<Array<{ pg_advisory_xact_lock: string }>>`
    SELECT pg_advisory_xact_lock(hashtextextended(${transaction.id}, 0))::text AS pg_advisory_xact_lock
  `;
  const current = await client.cloudTransaction.findUnique({
    where: { transactionId: transaction.id },
  });
  if (
    current &&
    (current.organizationId !== identity.organization_id ||
      current.branchId !== identity.branch_id ||
      current.deviceId !== identity.device_id ||
      current.syncNodeId !== syncNodeId)
  ) {
    throw new SyncError("TRANSACTION_SCOPE_CONFLICT", "The transaction is already assigned to another device.", 409);
  }
  if (
    current &&
    current.aggregateVersion >= BigInt(event.aggregateVersion)
  ) {
    return;
  }

  const createData = {
    transactionId: transaction.id,
    organizationId: identity.organization_id,
    branchId: identity.branch_id,
    deviceId: identity.device_id,
    syncNodeId,
    eventId: event.eventId,
    aggregateVersion: BigInt(event.aggregateVersion),
    tableId: transaction.tableId,
    relayNumber: transaction.relayNumber,
    location: transaction.location,
    cashierName: transaction.cashierName,
    customerName: transaction.customerName,
    startTime: new Date(transaction.startTime),
    endTime: new Date(transaction.endTime),
    durationSeconds: transaction.durationSeconds,
    paymentType: transaction.paymentType,
    paymentOption: transaction.paymentOption,
    paymentStatus: transaction.paymentStatus,
    pricingType: transaction.pricingType,
    promoId: transaction.promoId ?? null,
    totalAmount: transaction.totalAmount,
    pricingSnapshot: transaction.pricingSnapshot as Prisma.InputJsonValue,
    billingRuleSnapshot: transaction.billingRuleSnapshot as Prisma.InputJsonValue,
    payments: transaction.payments as Prisma.InputJsonValue,
    note: transaction.note ?? null,
    sourceCreatedAt: new Date(transaction.createdAt),
    sourceUpdatedAt: new Date(transaction.updatedAt),
  };
  if (current) {
    await client.cloudTransaction.update({
      where: { transactionId: transaction.id },
      data: {
        eventId: createData.eventId,
        aggregateVersion: createData.aggregateVersion,
        tableId: createData.tableId,
        relayNumber: createData.relayNumber,
        cashierName: createData.cashierName,
        customerName: createData.customerName,
        startTime: createData.startTime,
        endTime: createData.endTime,
        durationSeconds: createData.durationSeconds,
        paymentType: createData.paymentType,
        paymentOption: createData.paymentOption,
        paymentStatus: createData.paymentStatus,
        pricingType: createData.pricingType,
        promoId: createData.promoId,
        totalAmount: createData.totalAmount,
        pricingSnapshot: createData.pricingSnapshot,
        billingRuleSnapshot: createData.billingRuleSnapshot,
        payments: createData.payments,
        note: createData.note,
        sourceCreatedAt: createData.sourceCreatedAt,
        sourceUpdatedAt: createData.sourceUpdatedAt,
        receivedAt: new Date(),
      },
    });
    return;
  }
  await client.cloudTransaction.create({ data: createData });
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

  try {
    await prisma.$transaction(
      async (client) => {
        const identity = await assertSyncNode(client, syncNodeId);
        for (const event of events) {
          await persistTransaction(client, syncNodeId, identity, event);
        }
      },
      { maxWait: 10_000, timeout: 30_000 }
    );
    return {
      acknowledged: events.map((event) => event.eventId),
      acknowledgedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof SyncError) throw error;
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new SyncError("SYNC_SEQUENCE_CONFLICT", "A sequence or transaction version was already used.", 409);
    }
    throw error;
  }
};

export const getCloudSalesReport = async (
  organizationId: string,
  branchId: string | null,
  from: Date,
  to: Date
) => {
  if (branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: branchId, organizationId },
      select: { id: true },
    });
    if (!branch) {
      throw new SyncError("BRANCH_NOT_FOUND", "The requested branch is not in this organization.", 404);
    }
  }
  const rows = await prisma.cloudTransaction.findMany({
    where: {
      organizationId,
      ...(branchId ? { branchId } : {}),
      endTime: { gte: from, lt: to },
    },
    orderBy: { endTime: "desc" },
    select: {
      transactionId: true,
      branchId: true,
      tableId: true,
      relayNumber: true,
      location: true,
      cashierName: true,
      customerName: true,
      startTime: true,
      endTime: true,
      durationSeconds: true,
      paymentType: true,
      paymentOption: true,
      paymentStatus: true,
      pricingType: true,
      promoId: true,
      totalAmount: true,
      payments: true,
      sourceCreatedAt: true,
      receivedAt: true,
    },
  });
  let grossSalesCents = 0;
  let openBillCount = 0;
  let openBillAmountCents = 0;
  const transactions = rows.map((row) => {
    const totalAmountCents = Math.round(row.totalAmount.mul(100).toNumber());
    grossSalesCents += totalAmountCents;
    if (row.paymentStatus === "unpaid" || row.paymentStatus === "partial") {
      openBillCount += 1;
      if (!Array.isArray(row.payments)) {
        throw new Error("Stored transaction contains invalid payment data.");
      }
      const paidAmountCents = row.payments.reduce<number>((sum, payment) => {
        if (
          !payment ||
          typeof payment !== "object" ||
          Array.isArray(payment) ||
          typeof payment.amount !== "number" ||
          !Number.isFinite(payment.amount)
        ) {
          throw new Error("Stored transaction contains an invalid payment.");
        }
        return sum + Math.round(payment.amount * 100);
      }, 0);
      openBillAmountCents += Math.max(0, totalAmountCents - paidAmountCents);
    }
    return {
      id: row.transactionId,
      branchId: row.branchId,
      tableId: row.tableId,
      relayNumber: row.relayNumber,
      cashierName: row.cashierName,
      customerName: row.customerName,
      startTime: row.startTime,
      endTime: row.endTime,
      durationSeconds: row.durationSeconds,
      paymentType: row.paymentType,
      paymentOption: row.paymentOption,
      paymentStatus: row.paymentStatus,
      pricingType: row.pricingType,
      promoId: row.promoId,
      totalAmount: row.totalAmount.toNumber(),
      payments: row.payments,
      createdAt: row.sourceCreatedAt,
      syncedAt: row.receivedAt,
    };
  });
  return {
    transactions,
    summary: {
      transactionCount: rows.length,
      grossSales: grossSalesCents / 100,
      openBillCount,
      openBillAmount: openBillAmountCents / 100,
      unpaidCount: openBillCount,
      unpaidAmount: openBillAmountCents / 100,
    },
    from: from.toISOString(),
    to: to.toISOString(),
  };
};
