import { randomUUID } from "crypto";
import type { Prisma } from "../generated/prisma/client";

type TransactionDatabase = Prisma.TransactionClient;

const oneOf = <T extends string>(
  value: string,
  allowed: readonly T[],
  field: string
): T => {
  if (!allowed.includes(value as T)) {
    throw new Error(`Transaction contains an unsupported ${field}.`);
  }
  return value as T;
};

export const enqueueTransactionSnapshot = async (
  client: TransactionDatabase,
  transactionId: string,
  occurredAt = new Date()
): Promise<void> => {
  const transaction = await client.transaction.findUnique({
    where: { id: transactionId },
    include: {
      payments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!transaction) {
    throw new Error(`Transaction ${transactionId} was not found for synchronization.`);
  }

  const previous = await client.transactionOutbox.aggregate({
    where: { aggregateId: transactionId },
    _max: { aggregateVersion: true },
  });
  const aggregateVersion = (previous._max.aggregateVersion ?? 0n) + 1n;
  if (!Number.isSafeInteger(Number(aggregateVersion)) || aggregateVersion <= 0n) {
    throw new Error("Local transaction version is outside the supported range.");
  }
  // The event sequence is a database-owned PostgreSQL sequence, not a row ID.
  const [sequenceRow] = await client.$queryRaw<Array<{ sequence: bigint }>>`
    SELECT nextval('local_sync_event_sequence') AS sequence
  `;
  const sequence = Number(sequenceRow?.sequence);
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error("Local sync event sequence is outside the supported range.");
  }

  const event = {
    eventId: randomUUID(),
    installationId: (await client.localInstallation.findUnique({
      where: { id: 1 },
      select: { installationId: true },
    }))?.installationId,
    deviceId: transaction.deviceId,
    sequence,
    eventType: "transaction.completed",
    schemaVersion: 1,
    aggregateId: transaction.id,
    aggregateVersion: Number(aggregateVersion),
    occurredAt: occurredAt.toISOString(),
    payload: {
      transaction: {
        id: transaction.id,
        tableId: transaction.tableId,
        relayNumber: transaction.relayNumber,
        location: oneOf(transaction.location, ["vip2"], "location"),
        cashierName: transaction.cashierName,
        customerName: transaction.customerName,
        startTime: transaction.startTime.toISOString(),
        endTime: transaction.endTime.toISOString(),
        durationSeconds: transaction.durationSeconds,
        paymentType: oneOf(
          transaction.paymentType,
          ["tunai", "qris", "bb"],
          "payment type"
        ),
        paymentOption: oneOf(
          transaction.paymentOption,
          ["now", "later"],
          "payment option"
        ),
        paymentStatus: oneOf(
          transaction.paymentStatus,
          ["unpaid", "partial", "paid"],
          "payment status"
        ),
        pricingType: oneOf(
          transaction.pricingType,
          ["hourly", "promo"],
          "pricing type"
        ),
        promoId: transaction.promoId,
        totalAmount: transaction.totalAmount.toNumber(),
        pricingSnapshot: transaction.pricingSnapshot,
        billingRuleSnapshot: transaction.billingRuleSnapshot,
        note: transaction.note,
        createdAt: transaction.createdAt.toISOString(),
        updatedAt: transaction.updatedAt.toISOString(),
        payments: transaction.payments.map((payment) => ({
          id: payment.id,
          transactionId: payment.transactionId,
          paymentType: oneOf(
            payment.paymentType,
            ["tunai", "qris"],
            "payment type"
          ),
          amount: payment.amount.toNumber(),
          createdAt: payment.createdAt.toISOString(),
        })),
      },
    },
  };
  const identityAvailable = Boolean(
    event.installationId && transaction.deviceId
  );
  await client.transactionOutbox.create({
    data: {
      eventId: event.eventId,
      sequence: BigInt(sequence),
      eventType: event.eventType,
      schemaVersion: event.schemaVersion,
      aggregateId: transactionId,
      aggregateVersion,
      occurredAt,
      payload: event as Prisma.InputJsonValue,
      syncStatus: identityAvailable ? "pending" : "blocked",
      lastErrorCode: identityAvailable ? null : "IDENTITY_MISSING",
    },
  });
};
