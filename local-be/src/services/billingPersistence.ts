import { createHash, randomUUID } from "crypto";
import { existsSync, readFileSync } from "fs";
import { RelayData, PaymentOption, PaymentType } from "@shared-types/common";
import { BUSINESS_TIMEZONE, STATE_FILE } from "../config/constants";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { calculateFinalPayment } from "./priceCalculator";
import { enqueueTransactionSnapshot } from "./transactionOutbox";
import { getRelayState, updateRelayState } from "./relayState";
import { printBillingReceipt } from "./billingReceipt";

type RelayRecord = Omit<RelayData, "timer">;

type PaymentSnapshot = {
  pricingTiers: RelayRecord["pricingTiers"];
  promos: RelayRecord["promos"];
  selectedPromoId: string | null;
};

type PersistedRelayData = RelayRecord & {
  billingSessionId: string;
  selectedPromoId?: string | null;
};

interface BillingSessionForFinalization {
  id: string;
  table_id: string;
  relay_number: number;
  location: "vip2";
  cashier_name: string;
  customer_name: string;
  payment_type: PaymentType;
  payment_option: PaymentOption;
  pricing_snapshot: PaymentSnapshot;
  billing_rule_snapshot: Prisma.InputJsonObject;
  started_at: Date;
  device_id: string | null;
  global_user_id: string | null;
  configuration_release_id: string | null;
}

export interface RecoverableBillingSession {
  id: string;
  table_id: string;
  relay_number: number;
  location: "vip2";
  status: "starting" | "active" | "stopping";
  cashier_name: string;
  customer_name: string;
  payment_type: PaymentType;
  payment_option: PaymentOption;
  selected_promo_id: string | null;
  pricing_snapshot: PaymentSnapshot;
  billing_rule_snapshot: Prisma.InputJsonObject;
  started_at: Date;
  scheduled_end_at: Date | null;
}

interface LegacyRelayRecord {
  on?: unknown;
  endTime?: unknown;
  startTime?: unknown;
  pricingTiers?: unknown;
  promos?: unknown;
  customerName?: unknown;
  tableId?: unknown;
  relay?: unknown;
  location?: unknown;
  promoId?: unknown;
  selectedPromoId?: unknown;
  paymentType?: unknown;
  paymentOption?: unknown;
  cashierName?: unknown;
}

const BILLING_RULE_SNAPSHOT: Prisma.InputJsonObject = {
  remainderThresholdMinutes: 10,
  billingBlockMinutes: 10,
  roundingIncrement: 1000,
  roundingMode: "ceil",
  businessTimezone: BUSINESS_TIMEZONE,
};

const toPaymentSnapshotJson = (
  snapshot: PaymentSnapshot
): Prisma.InputJsonObject => ({
  pricingTiers: snapshot.pricingTiers.map((tier) => ({
    from: tier.from,
    to: tier.to,
    price: tier.price,
  })),
  promos: snapshot.promos.map((promo) => ({
    id: promo.id,
    name: promo.name,
    totalHour: promo.totalHour,
    price: promo.price,
    createdAt: promo.createdAt,
    updatedAt: promo.updatedAt,
  })),
  selectedPromoId: snapshot.selectedPromoId,
});

const parsePaymentSnapshot = (value: Prisma.JsonValue): PaymentSnapshot => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Billing session has an invalid pricing snapshot.");
  }
  const pricingTiers = value.pricingTiers;
  const promos = value.promos;
  const selectedPromoId = value.selectedPromoId;
  if (
    !Array.isArray(pricingTiers) ||
    !Array.isArray(promos) ||
    (selectedPromoId !== null && typeof selectedPromoId !== "string")
  ) {
    throw new Error("Billing session has an invalid pricing snapshot.");
  }
  return {
    pricingTiers: pricingTiers.map((tier) => {
      if (
        !tier ||
        typeof tier !== "object" ||
        Array.isArray(tier) ||
        typeof tier.from !== "string" ||
        typeof tier.to !== "string" ||
        typeof tier.price !== "number"
      ) {
        throw new Error("Billing session has an invalid pricing tier.");
      }
      return { from: tier.from, to: tier.to, price: tier.price };
    }),
    promos: promos.map((promo) => {
      if (
        !promo ||
        typeof promo !== "object" ||
        Array.isArray(promo) ||
        typeof promo.id !== "string" ||
        typeof promo.name !== "string" ||
        typeof promo.totalHour !== "number" ||
        typeof promo.price !== "number" ||
        typeof promo.createdAt !== "string" ||
        typeof promo.updatedAt !== "string"
      ) {
        throw new Error("Billing session has an invalid promotion.");
      }
      return {
        id: promo.id,
        name: promo.name,
        totalHour: promo.totalHour,
        price: promo.price,
        createdAt: promo.createdAt,
        updatedAt: promo.updatedAt,
      };
    }),
    selectedPromoId: typeof selectedPromoId === "string" ? selectedPromoId : null,
  };
};

const parseJsonObject = (
  value: Prisma.JsonValue,
  fieldName: string
): Prisma.InputJsonObject => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Billing session has an invalid ${fieldName}.`);
  }
  return value;
};

const getPaymentSnapshot = (relay: RelayRecord) => ({
  pricingTiers: relay.pricingTiers ?? [],
  promos: relay.promos ?? [],
  selectedPromoId:
    (relay as PersistedRelayData).selectedPromoId ?? relay.promoId ?? null,
});

const isPaymentType = (value: unknown): value is PaymentType =>
  value === "tunai" || value === "qris" || value === "bb";

const isPaymentOption = (value: unknown): value is PaymentOption =>
  value === "now" || value === "later";

const parseDate = (value: unknown, fallback: Date): Date => {
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? fallback : date;
};

const withTransaction = <T>(
  callback: (client: Prisma.TransactionClient) => Promise<T>
): Promise<T> =>
  prisma.$transaction(callback, { maxWait: 10_000, timeout: 30_000 });

const writeRelayState = async (
  client: Prisma.TransactionClient,
  relay: RelayRecord,
  sessionId: string | null,
  status: "vacant" | "starting" | "occupied" | "stopping" | "fault"
) => {
  const occupied = sessionId !== null;
  const data = {
    relayNumber: relay.relay,
    location: relay.location,
    relayOn: relay.on,
    isOccupied: occupied,
    occupancyStatus: status,
    billingSessionId: sessionId,
    endTime: relay.endTime,
    updatedAt: new Date(),
  };
  await client.relayState.upsert({
    where: { tableId: relay.tableId },
    create: { tableId: relay.tableId, ...data },
    update: data,
  });
};

const lockBillingSession = (
  client: Prisma.TransactionClient,
  sessionId: string
): Promise<Array<{ id: string }>> =>
  client.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM billing_sessions WHERE id = ${sessionId}::uuid FOR UPDATE
  `;

export const prepareBillingSession = async (
  relay: PersistedRelayData,
  globalUserId?: string | null
): Promise<void> => {
  const paymentSnapshot = getPaymentSnapshot(relay);
  const startTime = relay.startTime;

  await withTransaction(async (client) => {
    let identity: {
      deviceId: string;
      globalUserId: string;
    } | null = null;
    if (globalUserId) {
      await client.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM local_installation WHERE id = 1 FOR SHARE
      `;
      const row = await client.localInstallation.findUnique({
        where: { id: 1 },
        select: {
          installationId: true,
          deviceId: true,
        },
      });
      if (!row?.installationId) {
        throw new Error(
          "Cannot persist a billing session before Cloud authorization sync."
        );
      }
      identity = {
        deviceId: row.deviceId ?? row.installationId,
        globalUserId,
      };
    }

    await client.billingSession.create({
      data: {
        id: relay.billingSessionId,
        tableId: relay.tableId,
        relayNumber: relay.relay,
        location: relay.location,
        status: "starting",
        cashierName: relay.cashierName,
        customerName: relay.customerName ?? "org",
        paymentType: relay.paymentType,
        paymentOption: relay.paymentOption,
        selectedPromoId: paymentSnapshot.selectedPromoId,
        pricingSnapshot: toPaymentSnapshotJson(paymentSnapshot),
        billingRuleSnapshot: BILLING_RULE_SNAPSHOT,
        startedAt: startTime,
        scheduledEndAt: relay.endTime,
        deviceId: identity?.deviceId ?? null,
        globalUserId: identity?.globalUserId ?? null,
      },
    });
    await client.billingSessionPricingRevision.create({
      data: {
        billingSessionId: relay.billingSessionId,
        revision: 1,
        effectiveAt: startTime,
        reason: "session_start",
        pricingSnapshot: toPaymentSnapshotJson(paymentSnapshot),
        billingRuleSnapshot: BILLING_RULE_SNAPSHOT,
      },
    });

    await writeRelayState(
      client,
      { ...relay, on: false },
      relay.billingSessionId,
      "starting"
    );
  });
};

export const activateBillingSession = async (
  relay: PersistedRelayData,
  recordPricingRevision = false
): Promise<void> => {
  const paymentSnapshot = getPaymentSnapshot(relay);
  await withTransaction(async (client) => {
    await lockBillingSession(client, relay.billingSessionId);
    const current = await client.billingSession.findFirst({
      where: {
        id: relay.billingSessionId,
        status: { in: ["starting", "active"] },
      },
      select: {
        pricingSnapshot: true,
        billingRuleSnapshot: true,
        startedAt: true,
        deviceId: true,
        globalUserId: true,
        configurationReleaseId: true,
      },
    });
    if (!current) {
      throw new Error(
        `Cannot activate missing or closed billing session ${relay.billingSessionId}.`
      );
    }

    let activePricingSnapshot = toPaymentSnapshotJson(
      parsePaymentSnapshot(current.pricingSnapshot)
    );
    const activeBillingRuleSnapshot = parseJsonObject(
      current.billingRuleSnapshot,
      "billing rule snapshot"
    );
    if (recordPricingRevision) {
      const revision = await client.billingSessionPricingRevision.aggregate({
        where: { billingSessionId: relay.billingSessionId },
        _max: { revision: true },
      });
      await client.billingSessionPricingRevision.create({
        data: {
          billingSessionId: relay.billingSessionId,
          revision: (revision._max.revision ?? 0) + 1,
          effectiveAt: new Date(),
          reason: "extension",
          pricingSnapshot: toPaymentSnapshotJson(paymentSnapshot),
          billingRuleSnapshot: activeBillingRuleSnapshot,
        },
      });
      activePricingSnapshot = toPaymentSnapshotJson(paymentSnapshot);
    }

    const prepaidSeconds = relay.endTime
      ? Math.max(
          0,
          Math.floor(
            (relay.endTime.getTime() - current.startedAt.getTime()) / 1000
          )
        )
      : null;
    const isPaidNow =
      relay.paymentOption === "now" &&
      (relay.paymentType === "tunai" || relay.paymentType === "qris");
    if (relay.paymentOption === "now" && prepaidSeconds === null) {
      throw new Error("Pay-now billing requires a fixed session duration.");
    }
    const prepaidAmount = isPaidNow
      ? calculateFinalPayment(
          {
            startTime: current.startedAt,
            pricingTiers: paymentSnapshot.pricingTiers,
            promos: paymentSnapshot.promos,
            selectedPromoId: paymentSnapshot.selectedPromoId,
            billingRuleSnapshot: activeBillingRuleSnapshot,
          },
          prepaidSeconds!
        )
      : null;

    await client.billingSession.update({
      where: { id: relay.billingSessionId },
      data: {
        tableId: relay.tableId,
        relayNumber: relay.relay,
        location: relay.location,
        status: "active",
        cashierName: relay.cashierName,
        customerName: relay.customerName ?? "org",
        paymentType: relay.paymentType,
        paymentOption: relay.paymentOption,
        selectedPromoId: paymentSnapshot.selectedPromoId,
        pricingSnapshot: activePricingSnapshot,
        billingRuleSnapshot: activeBillingRuleSnapshot,
        scheduledEndAt: relay.endTime,
        startedAt: recordPricingRevision ? current.startedAt : relay.startTime,
        ...(prepaidAmount ? { totalAmount: prepaidAmount.amount } : {}),
        updatedAt: new Date(),
      },
    });

    await writeRelayState(client, relay, relay.billingSessionId, "occupied");

    if (prepaidAmount) {
      const transactionData = {
        tableId: relay.tableId,
        relayNumber: relay.relay,
        location: relay.location,
        cashierName: relay.cashierName,
        customerName: relay.customerName ?? "org",
        startTime: current.startedAt,
        endTime: relay.endTime!,
        durationSeconds: prepaidSeconds!,
        paymentType: relay.paymentType,
        paymentOption: relay.paymentOption,
        paymentStatus: "paid",
        pricingType: prepaidAmount.pricingType,
        promoId: paymentSnapshot.selectedPromoId,
        totalAmount: prepaidAmount.amount,
        pricingSnapshot: activePricingSnapshot,
        billingRuleSnapshot: activeBillingRuleSnapshot,
        deviceId: current.deviceId,
        globalUserId: current.globalUserId,
        configurationReleaseId: current.configurationReleaseId,
        updatedAt: new Date(),
      };
      const existingTransaction = await client.transaction.findUnique({
        where: { billingSessionId: relay.billingSessionId },
        select: { id: true },
      });

      if (existingTransaction) {
        await client.transaction.update({
          where: { id: existingTransaction.id },
          data: transactionData,
        });
        const existingPayments = await client.payment.findMany({
          where: { transactionId: existingTransaction.id },
          select: { id: true },
        });
        if (existingPayments.length > 0) {
          await client.payment.updateMany({
            where: { transactionId: existingTransaction.id },
            data: {
              paymentType: relay.paymentType,
              amount: prepaidAmount.amount,
            },
          });
        } else {
          await client.payment.create({
            data: {
              id: randomUUID(),
              transactionId: existingTransaction.id,
              paymentType: relay.paymentType,
              amount: prepaidAmount.amount,
            },
          });
        }
      } else {
        await client.transaction.create({
          data: {
            id: randomUUID(),
            billingSessionId: relay.billingSessionId,
            ...transactionData,
            payments: {
              create: {
                id: randomUUID(),
                paymentType: relay.paymentType,
                amount: prepaidAmount.amount,
              },
            },
          },
        });
      }
    }
  });
};

export const cancelBillingSession = async (
  relay: PersistedRelayData,
  reason: string
): Promise<void> => {
  await withTransaction(async (client) => {
    await client.billingSession.updateMany({
      where: {
        id: relay.billingSessionId,
        status: { in: ["starting", "active"] },
      },
      data: {
        status: "cancelled",
        endedAt: new Date(),
        failureReason: reason,
        updatedAt: new Date(),
      },
    });
    await writeRelayState(client, { ...relay, on: false, endTime: null }, null, "vacant");
  });
};

export const markBillingSessionStopping = async (
  tableId: string
): Promise<void> => {
  const sessionId = getRelayState()[tableId]?.billingSessionId;
  if (!sessionId) return;

  const result = await prisma.$transaction(async (client) => {
    const updated = await client.billingSession.updateMany({
      where: {
        id: sessionId,
        status: { in: ["starting", "active", "stopping"] },
        stopRequestedAt: null,
      },
      data: {
        status: "stopping",
        stopRequestedAt: new Date(),
        updatedAt: new Date(),
      },
    });
    if (updated.count === 1) return updated;
    return client.billingSession.updateMany({
      where: {
        id: sessionId,
        status: { in: ["starting", "active", "stopping"] },
      },
      data: { status: "stopping", updatedAt: new Date() },
    });
  });
  if (result.count !== 1) {
    throw new Error(`Could not mark billing session ${sessionId} as stopping.`);
  }
};

export const completeBillingSession = async (
  tableId: string,
  endedAt = new Date()
): Promise<void> => {
  const relay = getRelayState()[tableId] as PersistedRelayData | undefined;
  if (!relay?.billingSessionId) {
    throw new Error(`No persisted billing session found for table ${tableId}.`);
  }

  const transactionId = randomUUID();
  let deferredReceipt: Parameters<typeof printBillingReceipt>[0] | null = null;

  await withTransaction(async (client) => {
    await lockBillingSession(client, relay.billingSessionId);
    const storedSession = await client.billingSession.findFirst({
      where: {
        id: relay.billingSessionId,
        status: { in: ["starting", "active", "stopping"] },
      },
    });
    if (!storedSession) {
      const completed = await client.billingSession.findFirst({
        where: { id: relay.billingSessionId, status: "completed" },
        select: { id: true },
      });
      if (completed) {
        return;
      }
      throw new Error(
        `Billing session ${relay.billingSessionId} is missing or already closed.`
      );
    }
    const session: BillingSessionForFinalization = {
      id: storedSession.id,
      table_id: storedSession.tableId,
      relay_number: storedSession.relayNumber,
      location: "vip2",
      cashier_name: storedSession.cashierName,
      customer_name: storedSession.customerName,
      payment_type: storedSession.paymentType as PaymentType,
      payment_option: storedSession.paymentOption as PaymentOption,
      pricing_snapshot: parsePaymentSnapshot(storedSession.pricingSnapshot),
      billing_rule_snapshot: parseJsonObject(
        storedSession.billingRuleSnapshot,
        "billing rule snapshot"
      ),
      started_at: storedSession.startedAt,
      device_id: storedSession.deviceId,
      global_user_id: storedSession.globalUserId,
      configuration_release_id: storedSession.configurationReleaseId,
    };
    const snapshot = session.pricing_snapshot;
    if (
      !snapshot ||
      !Array.isArray(snapshot.pricingTiers) ||
      !Array.isArray(snapshot.promos)
    ) {
      throw new Error(
        `Billing session ${session.id} has an invalid pricing snapshot.`
      );
    }

    const seconds = Math.max(
      0,
      Math.floor((endedAt.getTime() - session.started_at.getTime()) / 1000)
    );
    const scheduledSeconds = storedSession.scheduledEndAt
      ? Math.max(
          0,
          Math.floor(
            (storedSession.scheduledEndAt.getTime() -
              session.started_at.getTime()) /
              1000
          )
        )
      : seconds;
    const billedSeconds =
      session.payment_option === "now" ? scheduledSeconds : seconds;
    const payment = calculateFinalPayment(
      {
        startTime: session.started_at,
        pricingTiers: snapshot.pricingTiers,
        promos: snapshot.promos,
        selectedPromoId: snapshot.selectedPromoId,
        billingRuleSnapshot: parseJsonObject(
          storedSession.billingRuleSnapshot,
          "billing rule snapshot"
        ),
      },
      billedSeconds
    );
    const isPaid =
      session.payment_option === "now" &&
      (session.payment_type === "tunai" ||
        session.payment_type === "qris");
    const relayForState: RelayRecord = {
      ...relay,
      tableId: session.table_id,
      relay: session.relay_number,
      location: session.location,
      startTime: session.started_at,
      pricingTiers: snapshot.pricingTiers,
      promos: snapshot.promos,
      selectedPromoId: snapshot.selectedPromoId,
      billingTimezone:
        typeof session.billing_rule_snapshot.businessTimezone === "string"
          ? session.billing_rule_snapshot.businessTimezone
          : BUSINESS_TIMEZONE,
      paymentType: session.payment_type,
      paymentOption: session.payment_option,
      cashierName: session.cashier_name,
      customerName: session.customer_name,
    };

    const transaction = await client.transaction.findUnique({
      where: { billingSessionId: session.id },
      select: { id: true },
    });
    const transactionData = {
      tableId: session.table_id,
      relayNumber: session.relay_number,
      location: session.location,
      cashierName: session.cashier_name,
      customerName: session.customer_name,
      endTime: endedAt,
      durationSeconds: seconds,
      paymentType: session.payment_type,
      paymentOption: session.payment_option,
      paymentStatus: isPaid ? "paid" : "unpaid",
      pricingType: payment.pricingType,
      promoId: snapshot.selectedPromoId,
      totalAmount: payment.amount,
      pricingSnapshot: toPaymentSnapshotJson(snapshot),
      billingRuleSnapshot: session.billing_rule_snapshot,
      deviceId: session.device_id,
      globalUserId: session.global_user_id,
      configurationReleaseId: session.configuration_release_id,
      updatedAt: endedAt,
    };
    const finalizedTransaction = transaction
      ? await client.transaction.update({
          where: { id: transaction.id },
          data: transactionData,
          select: { id: true },
        })
      : await client.transaction.create({
          data: {
            id: transactionId,
            billingSessionId: session.id,
            tableId: session.table_id,
            relayNumber: session.relay_number,
            location: session.location,
            cashierName: session.cashier_name,
            customerName: session.customer_name,
            startTime: session.started_at,
            endTime: endedAt,
            durationSeconds: seconds,
            paymentType: session.payment_type,
            paymentOption: session.payment_option,
            paymentStatus: isPaid ? "paid" : "unpaid",
            pricingType: payment.pricingType,
            promoId: snapshot.selectedPromoId,
            totalAmount: payment.amount,
            pricingSnapshot: toPaymentSnapshotJson(snapshot),
            billingRuleSnapshot: session.billing_rule_snapshot,
            deviceId: session.device_id,
            globalUserId: session.global_user_id,
            configurationReleaseId: session.configuration_release_id,
            ...(isPaid
              ? {
                  payments: {
                    create: {
                      id: randomUUID(),
                      paymentType: session.payment_type,
                      amount: payment.amount,
                    },
                  },
                }
              : {}),
          },
          select: { id: true },
        });

    if (transaction && isPaid) {
      const updatedPayments = await client.payment.updateMany({
        where: { transactionId: transaction.id },
        data: {
          paymentType: session.payment_type,
          amount: payment.amount,
        },
      });
      if (updatedPayments.count === 0) {
        await client.payment.create({
          data: {
            id: randomUUID(),
            transactionId: transaction.id,
            paymentType: session.payment_type,
            amount: payment.amount,
          },
        });
      }
    }

    await enqueueTransactionSnapshot(client, finalizedTransaction.id, endedAt);
    if (!isPaid) {
      deferredReceipt = {
        cashierName: session.cashier_name,
        customerName: session.customer_name,
        relayNumber: session.relay_number,
        startTime: session.started_at,
        durationSeconds: seconds,
        pricingTiers: snapshot.pricingTiers,
        promos: snapshot.promos,
        selectedPromoId: snapshot.selectedPromoId,
        billingTimezone:
          typeof session.billing_rule_snapshot.businessTimezone === "string"
            ? session.billing_rule_snapshot.businessTimezone
            : BUSINESS_TIMEZONE,
      };
    }

    await client.billingSession.update({
      where: { id: session.id },
      data: {
        status: "completed",
        endedAt,
        durationSeconds: seconds,
        totalAmount: payment.amount,
        updatedAt: new Date(),
      },
    });
    await writeRelayState(
      client,
      { ...relayForState, on: false, endTime: null },
      null,
      "vacant"
    );
  });
  if (deferredReceipt) {
    printBillingReceipt(deferredReceipt);
  }
};

export const transferBillingSession = async (
  fromTableId: string,
  toRelay: RelayRecord
): Promise<void> => {
  const sessionId = (toRelay as PersistedRelayData).billingSessionId;
  if (!sessionId) {
    throw new Error(`Cannot transfer table ${fromTableId} without a billing session.`);
  }

  await withTransaction(async (client) => {
    const updated = await client.billingSession.updateMany({
      where: { id: sessionId, status: "active" },
      data: {
        tableId: toRelay.tableId,
        relayNumber: toRelay.relay,
        updatedAt: new Date(),
      },
    });
    if (updated.count !== 1) {
      throw new Error(`Cannot transfer billing session ${sessionId}.`);
    }

    await writeRelayState(
      client,
      {
        ...toRelay,
        on: false,
        endTime: null,
      },
      null,
      "vacant"
    );
    await client.relayState.update({
      where: { tableId: toRelay.tableId },
      data: {
        relayNumber: toRelay.relay,
        location: toRelay.location,
        relayOn: true,
        isOccupied: true,
        occupancyStatus: "occupied",
        billingSessionId: sessionId,
        endTime: toRelay.endTime,
        updatedAt: new Date(),
      },
    });

    const source = getRelayState()[fromTableId];
    if (source) {
      await writeRelayState(client, { ...source, on: false, endTime: null }, null, "vacant");
    }
  });
};

export const importLegacyRelayState = async (): Promise<number> => {
  if (!existsSync(STATE_FILE)) {
    return 0;
  }

  const raw = readFileSync(STATE_FILE, "utf8");
  const payload: unknown = JSON.parse(raw);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(`Legacy relay state at ${STATE_FILE} must be a JSON object.`);
  }

  const checksum = createHash("sha256").update(raw).digest("hex");
  const sourcePath = STATE_FILE;
  let recordCount = 0;

  await withTransaction(async (client) => {
    await client.$queryRaw<Array<{ pg_advisory_xact_lock: string }>>`
      SELECT pg_advisory_xact_lock(hashtext(${"api-relay-legacy-state-import"}))::text AS pg_advisory_xact_lock
    `;
    await client.$queryRaw<Array<{ sourcePath: string }>>`
      SELECT source_path AS "sourcePath"
      FROM legacy_relay_state_imports
      WHERE source_path = ${sourcePath}
      FOR UPDATE
    `;
    const existing = await client.legacyRelayStateImport.findUnique({
      where: { sourcePath },
      select: { sourcePath: true },
    });
    if (existing) {
      return;
    }

    for (const [key, value] of Object.entries(payload)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error(`Invalid legacy relay record for ${key}.`);
      }
      const record = value as LegacyRelayRecord;
      if (record.location !== "vip2") {
        continue;
      }

      const relayNumber = Number(record.relay);
      if (!Number.isInteger(relayNumber) || relayNumber <= 0) {
        throw new Error(`Invalid relay number in legacy relay record ${key}.`);
      }

      const tableId =
        typeof record.tableId === "string" && record.tableId
          ? record.tableId
          : key;
      const now = new Date();
      const active = record.on === true;
      const startTime = parseDate(record.startTime, now);
      const endTime = record.endTime
        ? parseDate(record.endTime, now)
        : null;
      const sessionId = active ? randomUUID() : null;
      const paymentSnapshot: PaymentSnapshot = {
        pricingTiers: Array.isArray(record.pricingTiers)
          ? record.pricingTiers.map((tier) => {
              if (!tier || typeof tier !== "object" || Array.isArray(tier)) {
                throw new Error(`Invalid legacy pricing tier for ${key}.`);
              }
              const value = tier as Record<string, unknown>;
              if (
                typeof value.from !== "string" ||
                typeof value.to !== "string" ||
                typeof value.price !== "number"
              ) {
                throw new Error(`Invalid legacy pricing tier for ${key}.`);
              }
              return {
                from: value.from,
                to: value.to,
                price: value.price,
              };
            })
          : [],
        promos: Array.isArray(record.promos)
          ? record.promos.map((promo) => {
              if (!promo || typeof promo !== "object" || Array.isArray(promo)) {
                throw new Error(`Invalid legacy promotion for ${key}.`);
              }
              const value = promo as Record<string, unknown>;
              if (
                typeof value.id !== "string" ||
                typeof value.name !== "string" ||
                typeof value.totalHour !== "number" ||
                typeof value.price !== "number" ||
                typeof value.createdAt !== "string" ||
                typeof value.updatedAt !== "string"
              ) {
                throw new Error(`Invalid legacy promotion for ${key}.`);
              }
              return {
                id: value.id,
                name: value.name,
                totalHour: value.totalHour,
                price: value.price,
                createdAt: value.createdAt,
                updatedAt: value.updatedAt,
              };
            })
          : [],
        selectedPromoId:
          (typeof record.selectedPromoId === "string"
            ? record.selectedPromoId
            : typeof record.promoId === "string"
              ? record.promoId
              : null),
      };
      const paymentType = isPaymentType(record.paymentType)
        ? record.paymentType
        : "bb";
      const paymentOption = isPaymentOption(record.paymentOption)
        ? record.paymentOption
        : "later";

      if (sessionId) {
        await client.billingSession.create({
          data: {
            id: sessionId,
            tableId,
            relayNumber,
            location: "vip2",
            status: "active",
            cashierName:
              typeof record.cashierName === "string"
                ? record.cashierName
                : "legacy-import",
            customerName:
              typeof record.customerName === "string" &&
              record.customerName.trim()
                ? record.customerName
                : "org",
            paymentType,
            paymentOption,
            selectedPromoId: paymentSnapshot.selectedPromoId,
            pricingSnapshot: toPaymentSnapshotJson(paymentSnapshot),
            billingRuleSnapshot: BILLING_RULE_SNAPSHOT,
            startedAt: startTime,
            scheduledEndAt: endTime,
          },
        });
      }

      await client.relayState.createMany({
        data: [
          {
            tableId,
            relayNumber,
            location: "vip2",
            relayOn: active,
            isOccupied: active,
            occupancyStatus: active ? "occupied" : "vacant",
            billingSessionId: sessionId,
            endTime,
          },
        ],
        skipDuplicates: true,
      });
      recordCount += 1;
    }

    await client.legacyRelayStateImport.create({
      data: {
        sourcePath,
        sourceSha256: checksum,
        payload: JSON.parse(raw) as Prisma.InputJsonValue,
        recordCount,
      },
    });
  });

  return recordCount;
};

export const restoreBillingSessionLinks = async (): Promise<void> => {
  const rows = await prisma.relayState.findMany({
    where: { billingSessionId: { not: null } },
    select: { tableId: true, billingSessionId: true },
  });

  for (const row of rows) {
    if (!row.billingSessionId) continue;
    const relay = getRelayState()[row.tableId];
    if (relay?.on) {
      updateRelayState(row.tableId, {
        billingSessionId: row.billingSessionId,
      });
    }
  }
};

export const getRecoverableBillingSessions =
  async (): Promise<RecoverableBillingSession[]> => {
    const sessions = await prisma.billingSession.findMany({
      where: { status: { in: ["starting", "active", "stopping"] } },
      orderBy: { startedAt: "asc" },
    });
    return sessions.map((session) => ({
      id: session.id,
      table_id: session.tableId,
      relay_number: session.relayNumber,
      location: "vip2",
      status: session.status as RecoverableBillingSession["status"],
      cashier_name: session.cashierName,
      customer_name: session.customerName,
      payment_type: session.paymentType as PaymentType,
      payment_option: session.paymentOption as PaymentOption,
      selected_promo_id: session.selectedPromoId,
      pricing_snapshot: parsePaymentSnapshot(session.pricingSnapshot),
      billing_rule_snapshot: parseJsonObject(
        session.billingRuleSnapshot,
        "billing rule snapshot"
      ),
      started_at: session.startedAt,
      scheduled_end_at: session.scheduledEndAt,
    }));
  };
