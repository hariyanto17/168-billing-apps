import { pool } from "../db/pool";
import { createSyncNodeAssertion } from "./authService";
import { synchronizeConfiguration } from "./configurationSync";

interface OutboxRow {
  event_id: string;
  sequence: string;
  attempt_count: number;
  payload: Record<string, unknown>;
}

interface SyncResponse {
  status?: string;
  code?: string;
  data?: {
    acknowledged?: unknown;
  };
}

const BATCH_SIZE = 20;
const SYNC_INTERVAL_MS = 15_000;
let workerTimer: NodeJS.Timeout | null = null;
let synchronizationRunning = false;
let lastConfigurationSyncAt = 0;

const getCloudApiBase = (): string => {
  const configured = process.env.CLOUD_API_URL?.trim();
  if (!configured) throw new Error("CLOUD_API_URL is not configured.");
  const url = new URL(configured);
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("CLOUD_API_URL must be an HTTPS URL or a loopback development URL.");
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

const hasBranchIdentity = (row: OutboxRow): boolean => {
  const event = row.payload;
  return (
    typeof event.organizationId === "string" &&
    typeof event.branchId === "string" &&
    typeof event.deviceId === "string"
  );
};

const nextRetryAt = (attemptCount: number): Date => {
  const delaySeconds = Math.min(15 * 60, 5 * 2 ** Math.min(attemptCount, 8));
  return new Date(Date.now() + delaySeconds * 1000);
};

const deferRows = async (
  rows: OutboxRow[],
  errorCode: string,
  blocked = false
): Promise<void> => {
  for (const row of rows) {
    await pool.query(
      `UPDATE transaction_outbox
       SET attempt_count = attempt_count + 1,
           next_attempt_at = $2,
           last_attempted_at = NOW(),
           last_error_code = $3,
           sync_status = CASE WHEN $4 THEN 'blocked' ELSE 'pending' END
       WHERE event_id = $1 AND sync_status = 'pending'`,
      [row.event_id, nextRetryAt(row.attempt_count), errorCode, blocked]
    );
  }
};

const sendPendingEvents = async (rows: OutboxRow[]): Promise<void> => {
  const identified = rows.filter(hasBranchIdentity);
  const missingIdentity = rows.filter((row) => !hasBranchIdentity(row));
  if (missingIdentity.length) {
    for (const row of missingIdentity) {
      await pool.query(
        `UPDATE transaction_outbox
         SET sync_status = 'blocked', last_error_code = 'IDENTITY_MISSING'
         WHERE event_id = $1 AND sync_status = 'pending'`,
        [row.event_id]
      );
    }
  }
  if (!identified.length) return;

  let response: Response;
  let body: SyncResponse;
  try {
    const { token } = await createSyncNodeAssertion();
    response = await fetch(`${getCloudApiBase()}/api/sync/events`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        events: identified.map((row) => row.payload),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    body = await response.json().catch(() => ({}));
  } catch {
    await deferRows(identified, "CLOUD_UNAVAILABLE");
    return;
  }
  const acknowledged = Array.isArray(body.data?.acknowledged)
    ? body.data.acknowledged.filter(
        (eventId): eventId is string =>
          typeof eventId === "string" &&
          identified.some((row) => row.event_id === eventId)
      )
    : [];
  if (response.ok && body.status === "success") {
    if (acknowledged.length) {
      await pool.query(
        `UPDATE transaction_outbox
         SET sync_status = 'acknowledged', acknowledged_at = NOW(),
             last_error_code = NULL
         WHERE event_id = ANY($1::uuid[]) AND sync_status = 'pending'`,
        [acknowledged]
      );
    }
    const unacknowledged = identified.filter(
      (row) => !acknowledged.includes(row.event_id)
    );
    if (unacknowledged.length) {
      await deferRows(unacknowledged, "ACK_MISSING");
    }
    return;
  }

  const errorCode =
    typeof body.code === "string" && /^[A-Z0-9_]{1,64}$/.test(body.code)
      ? body.code
      : `HTTP_${response.status}`;
  const permanentFailure = response.status === 400 || response.status === 409;
  await deferRows(identified, errorCode, permanentFailure);
}

export const runSyncWorkerOnce = async (): Promise<void> => {
  if (synchronizationRunning) return;
  synchronizationRunning = true;
  try {
    if (Date.now() - lastConfigurationSyncAt >= 60_000) {
      lastConfigurationSyncAt = Date.now();
      try {
        await synchronizeConfiguration();
      } catch (error) {
        console.warn(
          `[Sync] Configuration attempt failed (${error instanceof Error ? error.name : "unknown"}).`
        );
      }
    }
    const pending = await pool.query<OutboxRow>(
      `SELECT event_id, sequence::text, attempt_count, payload
       FROM transaction_outbox
       WHERE sync_status = 'pending' AND next_attempt_at <= NOW()
       ORDER BY sequence
       LIMIT $1`,
      [BATCH_SIZE]
    );
    if (pending.rowCount) await sendPendingEvents(pending.rows);
  } finally {
    synchronizationRunning = false;
  }
};

export const startSyncWorker = (): NodeJS.Timeout => {
  if (workerTimer) return workerTimer;
  workerTimer = setInterval(() => {
    void runSyncWorkerOnce().catch((error: unknown) => {
      console.warn(
        `[Sync] Worker attempt failed (${error instanceof Error ? error.name : "unknown"}).`
      );
    });
  }, SYNC_INTERVAL_MS);
  void runSyncWorkerOnce().catch((error: unknown) => {
    console.warn(
      `[Sync] Initial worker attempt failed (${error instanceof Error ? error.name : "unknown"}).`
    );
  });
  return workerTimer;
};

export const stopSyncWorker = (): void => {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = null;
};
