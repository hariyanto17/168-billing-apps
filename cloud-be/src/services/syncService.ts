import { createHash } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { lockProductInventorySequence } from "./productService";

type JsonRecord = Record<string, unknown>;

interface TransactionPayload extends JsonRecord {
  id: string;
  billingSessionId?: string | null;
  tableId: string;
  relayNumber: number;
  cashierName: string;
  customerName: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  paymentType: "tunai" | "transfer" | "bb";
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

interface IncomingTransactionSyncEvent {
  eventId: string;
  installationId: string;
  deviceId: string;
  sequence: number;
  eventType: "transaction.completed";
  schemaVersion: number;
  aggregateId: string;
  aggregateVersion: number;
  occurredAt: string;
  payload: { transaction: TransactionPayload };
}

interface ProductSaleItemPayload extends JsonRecord {
  id: string;
  inventoryMovementId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface ProductSalePaymentPayload extends JsonRecord {
  id: string;
  paymentType: "tunai" | "transfer";
  amount: number;
  createdAt: string;
}

interface ProductSalePayload extends JsonRecord {
  id: string;
  billingSessionId?: string | null;
  orderType: "table" | "cafe" | "courier";
  customerName: string | null;
  cashierGlobalId: string | null;
  cashierName: string;
  totalAmount: number;
  note: string | null;
  createdAt: string;
  items: ProductSaleItemPayload[];
  payments: ProductSalePaymentPayload[];
}

interface IncomingProductSaleEvent {
  eventId: string;
  installationId: string;
  deviceId: string;
  sequence: number;
  eventType: "product_sale.completed";
  schemaVersion: number;
  aggregateId: string;
  aggregateVersion: number;
  occurredAt: string;
  payload: { productSale: ProductSalePayload };
}

type IncomingSyncEvent = IncomingTransactionSyncEvent | IncomingProductSaleEvent;

interface InstallationIdentity {
  installation_id: string;
}

export class SyncError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number,
    public readonly diagnosticCause?: unknown
  ) {
    super(message);
    this.name = "SyncError";
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const paymentTypes = new Set(["tunai", "transfer", "bb"]);
const paymentOptions = new Set(["now", "later"]);
const paymentStatuses = new Set(["unpaid", "partial", "paid"]);
const pricingTypes = new Set(["hourly", "promo"]);
const aggregateVersionConstraint =
  "cloud_sync_events_installation_aggregate_version_key";

const isRecord = (value: unknown): value is JsonRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const hashJson = (value: unknown): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(createHash("sha256").update(canonicalJson(value)).digest());

const isSameEventIgnoringSequence = (
  left: IncomingSyncEvent,
  right: IncomingSyncEvent
): boolean => {
  const { sequence: _leftSequence, ...leftContent } = left;
  const { sequence: _rightSequence, ...rightContent } = right;
  return canonicalJson(leftContent) === canonicalJson(rightContent);
};

const isSameStoredEvent = (
  prior: {
    eventId: string;
    installationId: string;
    deviceId: string;
    eventType: string;
    schemaVersion: number;
    aggregateId: string;
    aggregateVersion: bigint;
    occurredAt: Date;
    payload: unknown;
  },
  event: IncomingSyncEvent,
  installationId: string
): boolean => {
  if (
    prior.installationId !== installationId ||
    prior.deviceId !== event.deviceId ||
    prior.eventType !== event.eventType ||
    prior.schemaVersion !== event.schemaVersion ||
    prior.aggregateId !== event.aggregateId ||
    prior.aggregateVersion !== BigInt(event.aggregateVersion) ||
    prior.occurredAt.getTime() !== Date.parse(event.occurredAt) ||
    canonicalJson(prior.payload) !== canonicalJson(event.payload)
  ) {
    return false;
  }
  return true;
};

const isAggregateVersionUniqueConflict = (error: unknown): boolean => {
  if (!isRecord(error) || !isRecord(error.meta)) return false;
  const meta = error.meta;
  const exactFieldTargets = [
    ["installationId", "aggregateId", "aggregateVersion"],
    ["installation_id", "aggregate_id", "aggregate_version"],
  ];
  const isMatchingTarget = (target: unknown): boolean => {
    if (target === aggregateVersionConstraint) return true;
    if (isRecord(target)) {
      if (target.index === aggregateVersionConstraint) return true;
      target = target.fields;
    }
    return (
      Array.isArray(target) &&
      exactFieldTargets.some(
        (fields) =>
          target.length === fields.length &&
          target.every((field, index) => field === fields[index])
      )
    );
  };

  if (isMatchingTarget(meta.constraint) || isMatchingTarget(meta.target)) {
    return true;
  }
  if (isRecord(meta.driverAdapterError)) {
    const cause = meta.driverAdapterError.cause;
    if (isRecord(cause) && isMatchingTarget(cause.constraint)) return true;
  }
  return false;
};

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
    (value.billingSessionId !== null &&
      value.billingSessionId !== undefined &&
      (typeof value.billingSessionId !== "string" ||
        !uuidPattern.test(value.billingSessionId))) ||
    !Number.isSafeInteger(value.relayNumber) ||
    Number(value.relayNumber) <= 0 ||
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
    billingSessionId:
      typeof value.billingSessionId === "string"
        ? value.billingSessionId
        : null,
    tableId: value.tableId.trim(),
    relayNumber: Number(value.relayNumber),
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

const validateTransactionEvent = (value: unknown): IncomingTransactionSyncEvent => {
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
    typeof value.installationId !== "string" ||
    !uuidPattern.test(value.installationId) ||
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
    installationId: value.installationId,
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

const validateProductSaleEvent = (value: unknown): IncomingProductSaleEvent => {
  if (!isRecord(value) || !isRecord(value.payload) || !isRecord(value.payload.productSale)) {
    throw new SyncError("INVALID_EVENT", "A product sale event is invalid.", 400);
  }
  const sale = value.payload.productSale;
  const aggregateId = typeof value.aggregateId === "string" ? value.aggregateId : "";
  const orderType =
    sale.orderType === undefined
      ? sale.billingSessionId
        ? "table"
        : "cafe"
      : sale.orderType;
  if (
    sale.id !== aggregateId ||
    typeof sale.id !== "string" ||
    !uuidPattern.test(sale.id) ||
    (sale.billingSessionId !== null &&
      sale.billingSessionId !== undefined &&
      (typeof sale.billingSessionId !== "string" ||
        !uuidPattern.test(sale.billingSessionId))) ||
    (sale.cashierGlobalId !== null &&
      sale.cashierGlobalId !== undefined &&
      (typeof sale.cashierGlobalId !== "string" ||
        !uuidPattern.test(sale.cashierGlobalId))) ||
    typeof sale.cashierName !== "string" ||
    !sale.cashierName.trim() ||
    sale.cashierName.length > 200 ||
    (orderType !== "table" &&
      orderType !== "cafe" &&
      orderType !== "courier") ||
    (sale.customerName !== null &&
      sale.customerName !== undefined &&
      (typeof sale.customerName !== "string" ||
        sale.customerName.trim().length > 200)) ||
    !isFiniteNonNegative(sale.totalAmount) ||
    !isValidDate(sale.createdAt) ||
    (sale.note !== null && sale.note !== undefined && typeof sale.note !== "string") ||
    !Array.isArray(sale.items) ||
    sale.items.length < 1 ||
    sale.items.length > 100 ||
    !Array.isArray(sale.payments) ||
    sale.payments.length < 1 ||
    sale.payments.length > 10
  ) {
    throw new SyncError("INVALID_PRODUCT_SALE", "A product sale is invalid.", 400);
  }
  const itemIds = new Set<string>();
  const movementIds = new Set<string>();
  let itemsTotalCents = 0;
  const items = sale.items.map((item): ProductSaleItemPayload => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      !uuidPattern.test(item.id) ||
      typeof item.inventoryMovementId !== "string" ||
      !uuidPattern.test(item.inventoryMovementId) ||
      typeof item.productId !== "string" ||
      !uuidPattern.test(item.productId) ||
      typeof item.productName !== "string" ||
      !item.productName.trim() ||
      item.productName.length > 200 ||
      !Number.isSafeInteger(item.quantity) ||
      Number(item.quantity) <= 0 ||
      !isFiniteNonNegative(item.unitPrice) ||
      !isFiniteNonNegative(item.lineTotal) ||
      Math.round(Number(item.quantity) * item.unitPrice * 100) !==
        Math.round(item.lineTotal * 100) ||
      itemIds.has(item.id) ||
      movementIds.has(item.inventoryMovementId)
    ) {
      throw new SyncError("INVALID_PRODUCT_SALE", "A product sale item is invalid.", 400);
    }
    itemIds.add(item.id);
    movementIds.add(item.inventoryMovementId);
    itemsTotalCents += Math.round(item.lineTotal * 100);
    return {
      id: item.id,
      inventoryMovementId: item.inventoryMovementId,
      productId: item.productId,
      productName: item.productName.trim(),
      quantity: Number(item.quantity),
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    };
  });
  let paymentTotalCents = 0;
  const paymentIds = new Set<string>();
  const payments = sale.payments.map((payment): ProductSalePaymentPayload => {
    if (
      !isRecord(payment) ||
      typeof payment.id !== "string" ||
      !uuidPattern.test(payment.id) ||
      paymentIds.has(payment.id) ||
      (payment.paymentType !== "tunai" && payment.paymentType !== "transfer") ||
      !isFiniteNonNegative(payment.amount) ||
      payment.amount <= 0 ||
      !isValidDate(payment.createdAt)
    ) {
      throw new SyncError("INVALID_PRODUCT_SALE", "A product payment is invalid.", 400);
    }
    paymentIds.add(payment.id);
    paymentTotalCents += Math.round(payment.amount * 100);
    return {
      id: payment.id,
      paymentType: payment.paymentType,
      amount: payment.amount,
      createdAt: payment.createdAt,
    };
  });
  if (
    itemsTotalCents !== Math.round(sale.totalAmount * 100) ||
    paymentTotalCents !== Math.round(sale.totalAmount * 100)
  ) {
    throw new SyncError(
      "INVALID_PRODUCT_SALE",
      "Product sale items and payments must equal the sale total.",
      400
    );
  }
  if (
    typeof value.eventId !== "string" ||
    !uuidPattern.test(value.eventId) ||
    typeof value.installationId !== "string" ||
    !uuidPattern.test(value.installationId) ||
    typeof value.deviceId !== "string" ||
    !uuidPattern.test(value.deviceId) ||
    !Number.isSafeInteger(value.sequence) ||
    Number(value.sequence) <= 0 ||
    value.eventType !== "product_sale.completed" ||
    value.schemaVersion !== 1 ||
    !uuidPattern.test(aggregateId) ||
    !Number.isSafeInteger(value.aggregateVersion) ||
    Number(value.aggregateVersion) <= 0 ||
    !isValidDate(value.occurredAt)
  ) {
    throw new SyncError("INVALID_EVENT", "A product sale event is invalid.", 400);
  }
  return {
    eventId: value.eventId,
    installationId: value.installationId,
    deviceId: value.deviceId,
    sequence: Number(value.sequence),
    eventType: "product_sale.completed",
    schemaVersion: 1,
    aggregateId,
    aggregateVersion: Number(value.aggregateVersion),
    occurredAt: value.occurredAt,
    payload: {
      productSale: {
        id: sale.id,
        billingSessionId:
          typeof sale.billingSessionId === "string"
            ? sale.billingSessionId
            : null,
        orderType,
        customerName:
          typeof sale.customerName === "string"
            ? sale.customerName.trim() || null
            : null,
        cashierGlobalId:
          typeof sale.cashierGlobalId === "string" ? sale.cashierGlobalId : null,
        cashierName: sale.cashierName.trim(),
        totalAmount: sale.totalAmount,
        note: typeof sale.note === "string" ? sale.note : null,
        createdAt: sale.createdAt,
        items,
        payments,
      },
    },
  };
};

const validateEvent = (value: unknown): IncomingSyncEvent => {
  if (isRecord(value) && value.eventType === "product_sale.completed") {
    return validateProductSaleEvent(value);
  }
  return validateTransactionEvent(value);
};

const assertInstallation = async (
  client: Prisma.TransactionClient,
  installationId: string
): Promise<InstallationIdentity> => {
  const installation = await client.cloudInstallation.findUnique({
    where: { id: 1 },
    select: { installationId: true },
  });
  if (!installation || installation.installationId !== installationId) {
    throw new SyncError(
      "SYNC_SCOPE_MISMATCH",
      "The event does not belong to this Local installation.",
      403
    );
  }
  await client.cloudInstallation.update({
    where: { id: 1 },
    data: { status: "active", lastSeenAt: new Date() },
  });
  return { installation_id: installation.installationId };
};

const persistTransaction = async (
  client: Prisma.TransactionClient,
  identity: InstallationIdentity,
  event: IncomingTransactionSyncEvent
): Promise<void> => {
  if (event.installationId !== identity.installation_id) {
    throw new SyncError("SYNC_SCOPE_MISMATCH", "The event does not belong to this Local installation.", 403);
  }

  const transaction = event.payload.transaction;
  const eventHash = hashJson(event.payload);
  // Advisory locking covers the no-row-yet case for idempotent event insertion.
  await client.$queryRaw<Array<{ pg_advisory_xact_lock: string }>>`
    SELECT pg_advisory_xact_lock(hashtextextended(${event.eventId}, 0))::text AS pg_advisory_xact_lock
  `;
  const prior = await client.cloudSyncEvent.findUnique({
    where: { eventId: event.eventId },
  });
  if (prior) {
    if (isSameStoredEvent(prior, event, identity.installation_id)) {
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
      installationId: identity.installation_id,
      deviceId: event.deviceId,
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
    current && current.installationId !== identity.installation_id
  ) {
    throw new SyncError("TRANSACTION_SCOPE_CONFLICT", "The transaction is already assigned to another Local installation.", 409);
  }
  if (
    current &&
    current.aggregateVersion >= BigInt(event.aggregateVersion)
  ) {
    return;
  }

  const createData = {
    transactionId: transaction.id,
    installationId: identity.installation_id,
    deviceId: event.deviceId,
    eventId: event.eventId,
    aggregateVersion: BigInt(event.aggregateVersion),
    billingSessionId: transaction.billingSessionId ?? null,
    tableId: transaction.tableId,
    relayNumber: transaction.relayNumber,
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
        deviceId: createData.deviceId,
        eventId: createData.eventId,
        aggregateVersion: createData.aggregateVersion,
        billingSessionId: createData.billingSessionId,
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

const persistProductSale = async (
  client: Prisma.TransactionClient,
  identity: InstallationIdentity,
  event: IncomingProductSaleEvent
): Promise<void> => {
  if (event.installationId !== identity.installation_id) {
    throw new SyncError("SYNC_SCOPE_MISMATCH", "The event does not belong to this Local installation.", 403);
  }
  const sale = event.payload.productSale;
  const eventHash = hashJson(event.payload);
  await client.$queryRaw<Array<{ lock: string }>>`
    SELECT pg_advisory_xact_lock(hashtextextended(${event.eventId}, 0))::text AS lock
  `;
  const prior = await client.cloudSyncEvent.findUnique({
    where: { eventId: event.eventId },
  });
  if (prior) {
    if (isSameStoredEvent(prior, event, identity.installation_id)) {
      return;
    }
    throw new SyncError(
      "EVENT_ID_CONFLICT",
      "The event ID was already used for different data.",
      409
    );
  }

  await client.$queryRaw<Array<{ lock: string }>>`
    SELECT pg_advisory_xact_lock(hashtextextended(${sale.id}, 0))::text AS lock
  `;
  const existingSale = await client.cloudProductSale.findUnique({
    where: { id: sale.id },
    include: { items: true },
  });
  if (existingSale) {
    const latestEvent = await client.cloudSyncEvent.findFirst({
      where: {
        installationId: identity.installation_id,
        aggregateId: sale.id,
      },
      orderBy: { aggregateVersion: "desc" },
      select: { aggregateVersion: true },
    });
    if (
      !latestEvent ||
      BigInt(event.aggregateVersion) !== latestEvent.aggregateVersion + 1n
    ) {
      throw new SyncError(
        "SYNC_SEQUENCE_CONFLICT",
        "Product sale events must be applied in aggregate-version order.",
        409
      );
    }

    const existingItems = existingSale.items
      .map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toNumber(),
        lineTotal: item.lineTotal.toNumber(),
      }))
      .sort((left, right) => left.id.localeCompare(right.id));
    const incomingItems = sale.items
      .map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
      }))
      .sort((left, right) => left.id.localeCompare(right.id));
    if (
      existingSale.installationId !== identity.installation_id ||
      existingSale.cashierGlobalId !== sale.cashierGlobalId ||
      existingSale.cashierName !== sale.cashierName ||
      existingSale.billingSessionId !== (sale.billingSessionId ?? null) ||
      Math.round(existingSale.totalAmount.toNumber() * 100) !==
        Math.round(sale.totalAmount * 100) ||
      existingSale.note !== sale.note ||
      existingSale.sourceCreatedAt.getTime() !== Date.parse(sale.createdAt) ||
      canonicalJson(existingItems) !== canonicalJson(incomingItems)
    ) {
      throw new SyncError(
        "PRODUCT_SALE_CONFLICT",
        "A product sale correction cannot change its original sale details.",
        409
      );
    }
  } else if (event.aggregateVersion !== 1) {
    throw new SyncError(
      "SYNC_SEQUENCE_CONFLICT",
      "The first product sale event must have aggregate version 1.",
      409
    );
  }

  const productIds = [...new Set(sale.items.map((item) => item.productId))].sort();
  const products = existingSale
    ? []
    : await client.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true },
      });
  const availableProductIds = new Set(products.map((product) => product.id));
  if (!existingSale) await lockProductInventorySequence(client);
  await client.cloudSyncEvent.create({
    data: {
      eventId: event.eventId,
      installationId: identity.installation_id,
      deviceId: event.deviceId,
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
  if (existingSale) {
    await client.cloudProductSale.update({
      where: { id: sale.id },
      data: {
        eventId: event.eventId,
        billingSessionId: sale.billingSessionId ?? null,
        orderType: sale.orderType,
        customerName: sale.customerName,
      },
    });
    await client.cloudProductPayment.deleteMany({
      where: { saleId: sale.id },
    });
    await client.cloudProductPayment.createMany({
      data: sale.payments.map((payment) => ({
        id: payment.id,
        saleId: sale.id,
        paymentType: payment.paymentType,
        amount: payment.amount,
        createdAt: new Date(payment.createdAt),
      })),
    });
    return;
  }
  await client.cloudProductSale.create({
    data: {
      id: sale.id,
      billingSessionId: sale.billingSessionId ?? null,
      orderType: sale.orderType,
      customerName: sale.customerName,
      installationId: identity.installation_id,
      eventId: event.eventId,
      cashierGlobalId: sale.cashierGlobalId,
      cashierName: sale.cashierName,
      totalAmount: sale.totalAmount,
      note: sale.note,
      sourceCreatedAt: new Date(sale.createdAt),
      items: {
        create: sale.items.map((item) => ({
          id: item.id,
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        })),
      },
      payments: {
        create: sale.payments.map((payment) => ({
          id: payment.id,
          paymentType: payment.paymentType,
          amount: payment.amount,
          createdAt: new Date(payment.createdAt),
        })),
      },
    },
  });
  for (const item of [...sale.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
    if (!availableProductIds.has(item.productId)) continue;
    await client.product.update({
      where: { id: item.productId },
      data: { stockOnHand: { decrement: item.quantity } },
    });
    await client.productInventoryMovement.create({
      data: {
        id: item.inventoryMovementId,
        productId: item.productId,
        quantityDelta: -item.quantity,
        movementType: "sale",
        referenceId: sale.id,
        actorGlobalId: sale.cashierGlobalId,
        actorName: sale.cashierName,
        note: `Penjualan produk ${sale.id}`,
        occurredAt: new Date(sale.createdAt),
      },
    });
  }
};

export const ingestTransactionEvents = async (
  input: unknown
): Promise<{ acknowledged: string[]; acknowledgedAt: string }> => {
  if (!Array.isArray(input) || input.length === 0 || input.length > 50) {
    throw new SyncError("INVALID_BATCH", "A batch must contain between 1 and 50 events.", 400);
  }
  const eventsById = new Map<string, IncomingSyncEvent>();
  for (const value of input) {
    const event = validateEvent(value);
    const prior = eventsById.get(event.eventId);
    if (prior && !isSameEventIgnoringSequence(prior, event)) {
      throw new SyncError(
        "EVENT_ID_CONFLICT",
        "The event ID was repeated with different event data.",
        409
      );
    }
    if (!prior) eventsById.set(event.eventId, event);
  }
  const events = [...eventsById.values()];
  try {
    await prisma.$transaction(
      async (client) => {
        const identity = await assertInstallation(
          client,
          events[0].installationId
        );
        for (const event of events) {
          if (event.eventType === "transaction.completed") {
            await persistTransaction(client, identity, event);
          } else {
            await persistProductSale(client, identity, event);
          }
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
      if (isAggregateVersionUniqueConflict(error)) {
        throw new SyncError(
          "AGGREGATE_VERSION_CONFLICT",
          "This aggregate version was already used.",
          409,
          error
        );
      }
      throw new SyncError(
        "SYNC_CONFLICT",
        "A synchronization record conflicts with existing Cloud data.",
        409,
        error
      );
    }
    throw error;
  }
};

export const getCloudSalesReport = async (
  from: Date,
  to: Date
) => {
  const installation = await prisma.cloudInstallation.findUnique({
    where: { id: 1 },
    select: { installationId: true },
  });
  if (!installation) {
    throw new SyncError(
      "INSTALLATION_UNAVAILABLE",
      "The Local installation record is unavailable.",
      503
    );
  }
  const rows = await prisma.cloudTransaction.findMany({
    where: {
      installationId: installation.installationId,
      endTime: { gte: from, lt: to },
    },
    orderBy: { endTime: "desc" },
    select: {
      transactionId: true,
      billingSessionId: true,
      tableId: true,
      relayNumber: true,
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
      sourceUpdatedAt: true,
      receivedAt: true,
    },
  });
  const productRows = await prisma.cloudProductSale.findMany({
    where: {
      installationId: installation.installationId,
      sourceCreatedAt: { gte: from, lt: to },
    },
    include: {
      items: {
        orderBy: [{ productName: "asc" }, { id: "asc" }],
      },
      payments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ sourceCreatedAt: "desc" }, { id: "desc" }],
  });
  const productIds = [
    ...new Set(
      productRows.flatMap((sale) => sale.items.map((item) => item.productId))
    ),
  ];
  const productCategories = productIds.length
    ? await prisma.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          category: { select: { name: true } },
        },
      })
    : [];
  const productCategoryNames = new Map<string, string>(
    productCategories.map(
      (product) => [product.id, product.category.name] as const
    )
  );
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
      billingSessionId: row.billingSessionId ?? undefined,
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
      transactionKind: "table",
      promoId: row.promoId,
      totalAmount: row.totalAmount.toNumber(),
      payments: row.payments,
      createdAt: row.sourceCreatedAt,
      updatedAt: row.sourceUpdatedAt,
      syncedAt: row.receivedAt,
    };
  });
  const productSales = productRows.map((sale) => {
    grossSalesCents += Math.round(sale.totalAmount.mul(100).toNumber());
    return {
      id: sale.id,
      billingSessionId: sale.billingSessionId ?? undefined,
      orderType: sale.orderType,
      customerName: sale.customerName,
      cashierName: sale.cashierName,
      totalAmount: sale.totalAmount.toNumber(),
      note: sale.note,
      createdAt: sale.sourceCreatedAt,
      syncedAt: sale.receivedAt,
      items: sale.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        categoryName: productCategoryNames.get(item.productId),
        quantity: item.quantity,
        unitPrice: item.unitPrice.toNumber(),
        lineTotal: item.lineTotal.toNumber(),
      })),
      payments: sale.payments.map((payment) => ({
        id: payment.id,
        saleId: sale.id,
        paymentType: payment.paymentType,
        amount: payment.amount.toNumber(),
        createdAt: payment.createdAt,
      })),
    };
  });
  return {
    installationId: installation.installationId,
    transactions,
    productSales,
    summary: {
      transactionCount: rows.length + productRows.length,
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
