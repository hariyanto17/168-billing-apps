import { randomUUID } from "crypto";
import { PoolClient } from "pg";

export const enqueueTransactionSnapshot = async (
  client: PoolClient,
  transactionId: string,
  occurredAt = new Date()
): Promise<void> => {
  const result = await client.query<{
    id: string;
    organization_id: string | null;
    branch_id: string | null;
    device_id: string | null;
    table_id: string;
    relay_number: number;
    location: "vip2";
    cashier_name: string;
    customer_name: string;
    start_time: Date;
    end_time: Date;
    duration_seconds: number;
    payment_type: "tunai" | "qris" | "bb";
    payment_option: "now" | "later";
    payment_status: "unpaid" | "partial" | "paid";
    pricing_type: "hourly" | "promo";
    promo_id: string | null;
    total_amount: number;
    pricing_snapshot: Record<string, unknown>;
    billing_rule_snapshot: Record<string, unknown>;
    note: string | null;
    created_at: Date;
    updated_at: Date;
    payments: Array<{
      id: string;
      transactionId: string;
      paymentType: "tunai" | "qris";
      amount: number;
      createdAt: string;
    }>;
  }>(
    `SELECT t.id, t.organization_id, t.branch_id, t.device_id,
            t.table_id, t.relay_number, t.location, t.cashier_name,
            t.customer_name, t.start_time, t.end_time, t.duration_seconds,
            t.payment_type, t.payment_option, t.payment_status,
            t.pricing_type, t.promo_id, t.total_amount::float8 AS total_amount,
            t.pricing_snapshot, t.billing_rule_snapshot, t.note,
            t.created_at, t.updated_at,
            COALESCE(
              jsonb_agg(
                jsonb_build_object(
                  'id', p.id,
                  'transactionId', p.transaction_id,
                  'paymentType', p.payment_type,
                  'amount', p.amount::float8,
                  'createdAt', p.created_at
                ) ORDER BY p.created_at, p.id
              ) FILTER (WHERE p.id IS NOT NULL),
              '[]'::jsonb
            ) AS payments
     FROM transactions t
     LEFT JOIN payments p ON p.transaction_id = t.id
     WHERE t.id = $1
     GROUP BY t.id`,
    [transactionId]
  );
  const transaction = result.rows[0];
  if (!transaction) {
    throw new Error(`Transaction ${transactionId} was not found for synchronization.`);
  }

  const nextVersion = await client.query<{ version: string }>(
    `SELECT (COALESCE(MAX(aggregate_version), 0) + 1)::text AS version
     FROM transaction_outbox
     WHERE aggregate_id = $1`,
    [transactionId]
  );
  const aggregateVersion = Number(nextVersion.rows[0]?.version);
  if (!Number.isSafeInteger(aggregateVersion) || aggregateVersion <= 0) {
    throw new Error("Local transaction version is outside the supported range.");
  }
  const sequenceResult = await client.query<{ sequence: string }>(
    "SELECT nextval('local_sync_event_sequence')::text AS sequence"
  );
  const sequence = Number(sequenceResult.rows[0]?.sequence);
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error("Local sync event sequence is outside the supported range.");
  }

  const occurredAtIso = occurredAt.toISOString();
  const event = {
    eventId: randomUUID(),
    organizationId: transaction.organization_id,
    branchId: transaction.branch_id,
    deviceId: transaction.device_id,
    sequence,
    eventType: "transaction.completed",
    schemaVersion: 1,
    aggregateId: transaction.id,
    aggregateVersion,
    occurredAt: occurredAtIso,
    payload: {
      transaction: {
        id: transaction.id,
        tableId: transaction.table_id,
        relayNumber: transaction.relay_number,
        location: transaction.location,
        cashierName: transaction.cashier_name,
        customerName: transaction.customer_name,
        startTime: transaction.start_time.toISOString(),
        endTime: transaction.end_time.toISOString(),
        durationSeconds: transaction.duration_seconds,
        paymentType: transaction.payment_type,
        paymentOption: transaction.payment_option,
        paymentStatus: transaction.payment_status,
        pricingType: transaction.pricing_type,
        promoId: transaction.promo_id,
        totalAmount: transaction.total_amount,
        pricingSnapshot: transaction.pricing_snapshot,
        billingRuleSnapshot: transaction.billing_rule_snapshot,
        note: transaction.note,
        createdAt: transaction.created_at.toISOString(),
        updatedAt: transaction.updated_at.toISOString(),
        payments: transaction.payments,
      },
    },
  };
  const identityAvailable = Boolean(
    transaction.organization_id && transaction.branch_id && transaction.device_id
  );
  await client.query(
    `INSERT INTO transaction_outbox (
       event_id, sequence, event_type, schema_version, aggregate_id,
       aggregate_version, occurred_at, payload, sync_status,
       last_error_code
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      event.eventId,
      sequence,
      event.eventType,
      event.schemaVersion,
      transactionId,
      aggregateVersion,
      occurredAt,
      JSON.stringify(event),
      identityAvailable ? "pending" : "blocked",
      identityAvailable ? null : "IDENTITY_MISSING",
    ]
  );
};
