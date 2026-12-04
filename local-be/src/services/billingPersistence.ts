import { createHash, randomUUID } from "crypto";
import { existsSync, readFileSync } from "fs";
import { PoolClient } from "pg";
import { RelayData, PaymentOption, PaymentType } from "@shared-types/common";
import { BUSINESS_TIMEZONE, STATE_FILE } from "../config/constants";
import { pool } from "../db/pool";
import { calculateFinalPayment } from "./priceCalculator";
import { enqueueTransactionSnapshot } from "./transactionOutbox";
import { getRelayState, updateRelayState } from "./relayState";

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
  billing_rule_snapshot: Record<string, unknown>;
  started_at: Date;
  organization_id: string | null;
  branch_id: string | null;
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
  billing_rule_snapshot: Record<string, unknown>;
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

const BILLING_RULE_SNAPSHOT = {
  remainderThresholdMinutes: 10,
  billingBlockMinutes: 10,
  roundingIncrement: 1000,
  roundingMode: "ceil",
  businessTimezone: BUSINESS_TIMEZONE,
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

const withTransaction = async <T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const writeRelayState = async (
  client: PoolClient,
  relay: RelayRecord,
  sessionId: string | null,
  status: "vacant" | "starting" | "occupied" | "stopping" | "fault"
) => {
  const occupied = sessionId !== null;
  await client.query(
    `INSERT INTO relay_states (
       table_id, relay_number, location, relay_on, is_occupied,
       occupancy_status, billing_session_id, end_time, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (table_id) DO UPDATE SET
       relay_number = EXCLUDED.relay_number,
       location = EXCLUDED.location,
       relay_on = EXCLUDED.relay_on,
       is_occupied = EXCLUDED.is_occupied,
       occupancy_status = EXCLUDED.occupancy_status,
       billing_session_id = EXCLUDED.billing_session_id,
       end_time = EXCLUDED.end_time,
       updated_at = NOW()`,
    [
      relay.tableId,
      relay.relay,
      relay.location,
      relay.on,
      occupied,
      status,
      sessionId,
      relay.endTime,
    ]
  );
};

export const prepareBillingSession = async (
  relay: PersistedRelayData,
  globalUserId?: string | null
): Promise<void> => {
  const paymentSnapshot = getPaymentSnapshot(relay);
  const startTime = relay.startTime;

  await withTransaction(async (client) => {
    let identity: {
      organizationId: string;
      branchId: string;
      deviceId: string;
      globalUserId: string;
    } | null = null;
    if (globalUserId) {
      const installation = await client.query<{
        organization_id: string | null;
        branch_id: string | null;
        device_id: string | null;
        enrollment_status: string;
      }>(
        `SELECT organization_id, branch_id, device_id, enrollment_status
         FROM local_installation WHERE id = 1 FOR SHARE`
      );
      const row = installation.rows[0];
      if (
        row?.enrollment_status !== "active" ||
        !row.organization_id ||
        !row.branch_id ||
        !row.device_id
      ) {
        throw new Error("Cannot persist a billing session without an enrolled device.");
      }
      identity = {
        organizationId: row.organization_id,
        branchId: row.branch_id,
        deviceId: row.device_id,
        globalUserId,
      };
    }

    await client.query(
      `INSERT INTO billing_sessions (
         id, table_id, relay_number, location, status, cashier_name,
         customer_name, payment_type, payment_option, selected_promo_id,
         pricing_snapshot, billing_rule_snapshot, started_at, scheduled_end_at,
         organization_id, branch_id, device_id, global_user_id
       )
       VALUES ($1, $2, $3, $4, 'starting', $5, $6, $7, $8, $9, $10, $11,
               $12, $13, $14, $15, $16, $17)`,
      [
        relay.billingSessionId,
        relay.tableId,
        relay.relay,
        relay.location,
        relay.cashierName,
        relay.customerName ?? "org",
        relay.paymentType,
        relay.paymentOption,
        paymentSnapshot.selectedPromoId,
        paymentSnapshot,
        BILLING_RULE_SNAPSHOT,
        startTime,
        relay.endTime,
        identity?.organizationId ?? null,
        identity?.branchId ?? null,
        identity?.deviceId ?? null,
        identity?.globalUserId ?? null,
      ]
    );
    await client.query(
      `INSERT INTO billing_session_pricing_revisions (
         billing_session_id, revision, effective_at, reason,
         pricing_snapshot, billing_rule_snapshot
       )
       VALUES ($1, 1, $2, 'session_start', $3, $4)`,
      [
        relay.billingSessionId,
        startTime,
        paymentSnapshot,
        BILLING_RULE_SNAPSHOT,
      ]
    );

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
    const current = await client.query<{
      pricing_snapshot: Record<string, unknown>;
      billing_rule_snapshot: Record<string, unknown>;
      started_at: Date;
    }>(
      `SELECT pricing_snapshot, billing_rule_snapshot, started_at
       FROM billing_sessions
       WHERE id = $1 AND status IN ('starting', 'active')
       FOR UPDATE`,
      [relay.billingSessionId]
    );
    if (current.rowCount !== 1) {
      throw new Error(
        `Cannot activate missing or closed billing session ${relay.billingSessionId}.`
      );
    }

    let activePricingSnapshot = current.rows[0].pricing_snapshot;
    let activeBillingRuleSnapshot = current.rows[0].billing_rule_snapshot;
    if (recordPricingRevision) {
      const revision = await client.query<{ next_revision: number }>(
        `SELECT COALESCE(MAX(revision), 0) + 1 AS next_revision
         FROM billing_session_pricing_revisions
         WHERE billing_session_id = $1`,
        [relay.billingSessionId]
      );
      await client.query(
        `INSERT INTO billing_session_pricing_revisions (
           billing_session_id, revision, effective_at, reason,
           pricing_snapshot, billing_rule_snapshot
         )
         VALUES ($1, $2, $3, 'extension', $4, $5)`,
        [
          relay.billingSessionId,
          revision.rows[0].next_revision,
          new Date(),
          paymentSnapshot,
          activeBillingRuleSnapshot,
        ]
      );
      activePricingSnapshot = paymentSnapshot;
    }

    const updated = await client.query(
      `UPDATE billing_sessions
       SET table_id = $2, relay_number = $3, location = $4, status = 'active',
           cashier_name = $5, customer_name = $6, payment_type = $7,
           payment_option = $8, selected_promo_id = $9, pricing_snapshot = $10,
           billing_rule_snapshot = $11, scheduled_end_at = $12, started_at = $13,
           updated_at = NOW()
       WHERE id = $1 AND status IN ('starting', 'active')
       RETURNING id`,
      [
        relay.billingSessionId,
        relay.tableId,
        relay.relay,
        relay.location,
        relay.cashierName,
        relay.customerName ?? "org",
        relay.paymentType,
        relay.paymentOption,
        paymentSnapshot.selectedPromoId,
        activePricingSnapshot,
        activeBillingRuleSnapshot,
        relay.endTime,
        recordPricingRevision ? current.rows[0].started_at : relay.startTime,
      ]
    );

    if (updated.rowCount !== 1) {
      throw new Error(
        `Cannot activate missing or closed billing session ${relay.billingSessionId}.`
      );
    }

    await writeRelayState(client, relay, relay.billingSessionId, "occupied");
  });
};

export const cancelBillingSession = async (
  relay: PersistedRelayData,
  reason: string
): Promise<void> => {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE billing_sessions
       SET status = 'cancelled', ended_at = NOW(), failure_reason = $2,
           updated_at = NOW()
       WHERE id = $1 AND status IN ('starting', 'active')`,
      [relay.billingSessionId, reason]
    );
    await writeRelayState(client, { ...relay, on: false, endTime: null }, null, "vacant");
  });
};

export const markBillingSessionStopping = async (
  tableId: string
): Promise<void> => {
  const sessionId = getRelayState()[tableId]?.billingSessionId;
  if (!sessionId) return;

  const result = await pool.query(
    `UPDATE billing_sessions
     SET status = 'stopping', stop_requested_at = COALESCE(stop_requested_at, NOW()),
         updated_at = NOW()
     WHERE id = $1 AND status IN ('starting', 'active', 'stopping')`,
    [sessionId]
  );
  if (result.rowCount !== 1) {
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

  await withTransaction(async (client) => {
    const result = await client.query<BillingSessionForFinalization>(
      `SELECT id, table_id, relay_number, location, cashier_name,
              customer_name, payment_type, payment_option,
              pricing_snapshot, billing_rule_snapshot, started_at,
              organization_id, branch_id, device_id, global_user_id,
              configuration_release_id
       FROM billing_sessions
       WHERE id = $1 AND status IN ('starting', 'active', 'stopping')
       FOR UPDATE`,
      [relay.billingSessionId]
    );
    if (result.rowCount !== 1) {
      const completed = await client.query(
        `SELECT id FROM billing_sessions
         WHERE id = $1 AND status = 'completed'`,
        [relay.billingSessionId]
      );
      if (completed.rowCount === 1) {
        return;
      }
      throw new Error(
        `Billing session ${relay.billingSessionId} is missing or already closed.`
      );
    }
    const session = result.rows[0];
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
    const payment = calculateFinalPayment(
      {
        startTime: session.started_at,
        pricingTiers: snapshot.pricingTiers,
        promos: snapshot.promos,
        selectedPromoId: snapshot.selectedPromoId,
        billingRuleSnapshot: session.billing_rule_snapshot,
      },
      seconds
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

    const inserted = await client.query(
      `INSERT INTO transactions (
         id, billing_session_id, table_id, relay_number, location,
         cashier_name, customer_name, start_time, end_time, duration_seconds,
         payment_type, payment_option, payment_status, pricing_type, promo_id,
         total_amount, pricing_snapshot, billing_rule_snapshot,
         organization_id, branch_id, device_id, global_user_id,
         configuration_release_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
               $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
       ON CONFLICT (billing_session_id) DO NOTHING
       RETURNING id, created_at, updated_at`,
      [
        transactionId,
        session.id,
        session.table_id,
        session.relay_number,
        session.location,
        session.cashier_name,
        session.customer_name,
        session.started_at,
        endedAt,
        seconds,
        session.payment_type,
        session.payment_option,
        isPaid ? "paid" : "unpaid",
        payment.pricingType,
        snapshot.selectedPromoId,
        payment.amount,
        snapshot,
        session.billing_rule_snapshot,
        session.organization_id,
        session.branch_id,
        session.device_id,
        session.global_user_id,
        session.configuration_release_id,
      ]
    );

    if (inserted.rowCount === 1 && isPaid) {
      await client.query(
        `INSERT INTO payments (id, transaction_id, payment_type, amount)
         VALUES ($1, $2, $3, $4)`,
        [randomUUID(), transactionId, session.payment_type, payment.amount]
      );
    }

    if (inserted.rowCount === 1) {
      await enqueueTransactionSnapshot(client, transactionId, endedAt);
    }

    await client.query(
      `UPDATE billing_sessions
       SET status = 'completed', ended_at = $2, duration_seconds = $3,
           total_amount = $4, updated_at = NOW()
       WHERE id = $1`,
      [session.id, endedAt, seconds, payment.amount]
    );
    await writeRelayState(
      client,
      { ...relayForState, on: false, endTime: null },
      null,
      "vacant"
    );
  });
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
    const updated = await client.query(
      `UPDATE billing_sessions
       SET table_id = $2, relay_number = $3, updated_at = NOW()
       WHERE id = $1 AND status = 'active'
       RETURNING id`,
      [sessionId, toRelay.tableId, toRelay.relay]
    );
    if (updated.rowCount !== 1) {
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
    await client.query(
      `UPDATE relay_states
       SET relay_number = $2, location = $3, relay_on = TRUE,
           is_occupied = $4, occupancy_status = $5,
           billing_session_id = $6, end_time = $7, updated_at = NOW()
       WHERE table_id = $1`,
      [
        toRelay.tableId,
        toRelay.relay,
        toRelay.location,
        true,
        "occupied",
        sessionId,
        toRelay.endTime,
      ]
    );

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
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "api-relay-legacy-state-import",
    ]);

    const existing = await client.query(
      `SELECT source_sha256 FROM legacy_relay_state_imports
       WHERE source_path = $1 FOR UPDATE`,
      [sourcePath]
    );
    if (existing.rowCount) {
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
      const paymentSnapshot = {
        pricingTiers: Array.isArray(record.pricingTiers)
          ? record.pricingTiers
          : [],
        promos: Array.isArray(record.promos) ? record.promos : [],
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
        await client.query(
          `INSERT INTO billing_sessions (
             id, table_id, relay_number, location, status, cashier_name,
             customer_name, payment_type, payment_option, selected_promo_id,
             pricing_snapshot, billing_rule_snapshot, started_at,
             scheduled_end_at
           )
           VALUES ($1, $2, $3, 'vip2', 'active', $4, $5, $6, $7, $8,
                   $9, $10, $11, $12)`,
          [
            sessionId,
            tableId,
            relayNumber,
            typeof record.cashierName === "string"
              ? record.cashierName
              : "legacy-import",
            typeof record.customerName === "string" &&
            record.customerName.trim()
              ? record.customerName
              : "org",
            paymentType,
            paymentOption,
            paymentSnapshot.selectedPromoId,
            paymentSnapshot,
            BILLING_RULE_SNAPSHOT,
            startTime,
            endTime,
          ]
        );
      }

      await client.query(
        `INSERT INTO relay_states (
           table_id, relay_number, location, relay_on, is_occupied,
           occupancy_status, billing_session_id, end_time
         )
         VALUES ($1, $2, 'vip2', $3, $4, $5, $6, $7)
         ON CONFLICT (table_id) DO NOTHING`,
        [
          tableId,
          relayNumber,
          active,
          active,
          active ? "occupied" : "vacant",
          sessionId,
          endTime,
        ]
      );
      recordCount += 1;
    }

    await client.query(
      `INSERT INTO legacy_relay_state_imports (
         source_path, source_sha256, payload, record_count
       ) VALUES ($1, $2, $3, $4)`,
      [sourcePath, checksum, payload, recordCount]
    );
  });

  return recordCount;
};

export const restoreBillingSessionLinks = async (): Promise<void> => {
  const result = await pool.query<{
    table_id: string;
    billing_session_id: string;
  }>(
    `SELECT table_id, billing_session_id
     FROM relay_states
     WHERE billing_session_id IS NOT NULL`
  );

  for (const row of result.rows) {
    const relay = getRelayState()[row.table_id];
    if (relay?.on) {
      updateRelayState(row.table_id, {
        billingSessionId: row.billing_session_id,
      });
    }
  }
};

export const getRecoverableBillingSessions =
  async (): Promise<RecoverableBillingSession[]> => {
    const result = await pool.query<RecoverableBillingSession>(
      `SELECT id, table_id, relay_number, location, status, cashier_name,
              customer_name, payment_type, payment_option, selected_promo_id,
              pricing_snapshot, billing_rule_snapshot, started_at,
              scheduled_end_at
       FROM billing_sessions
       WHERE status IN ('starting', 'active', 'stopping')
       ORDER BY started_at`
    );
    return result.rows;
  };
