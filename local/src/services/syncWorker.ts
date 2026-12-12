import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import {
  createCloudDeviceAuthorization,
  isDeviceEnrolled,
} from "./authService";
import { synchronizeConfiguration } from "./configurationSync";
import { getConfigurationSyncDiagnostic } from "./configurationSyncDiagnostics";
import { synchronizeProductCatalog } from "./productCatalogSync";
import { getCloudApiBase } from "./cloudApi";

interface OutboxRow {
  eventId: string;
  sequence: bigint;
  attemptCount: number;
  payload: Prisma.JsonValue;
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
let lastProductCatalogSyncAt = 0;

const hasInstallationIdentity = (row: OutboxRow): boolean => {
  const event = row.payload;
  return (
    event !== null &&
    typeof event === "object" &&
    !Array.isArray(event) &&
    typeof event.installationId === "string" &&
    typeof event.deviceId === "string"
  );
};

const nextRetryAt = (attemptCount: number): Date => {
  const delaySeconds = Math.min(15 * 60, 5 * 2 ** Math.min(attemptCount, 8));
  return new Date(Date.now() + delaySeconds * 1000);
};

export const isPermanentSyncFailure = (
  status: number,
  errorCode: string
): boolean =>
  status === 400 ||
  (status === 409 && errorCode !== "SYNC_SEQUENCE_CONFLICT");

const deferRows = async (
  rows: OutboxRow[],
  errorCode: string,
  blocked = false
): Promise<void> => {
  await Promise.all(
    rows.map((row) =>
      prisma.transactionOutbox.updateMany({
        where: { eventId: row.eventId, syncStatus: "pending" },
        data: {
          attemptCount: { increment: 1 },
          nextAttemptAt: nextRetryAt(row.attemptCount),
          lastAttemptedAt: new Date(),
          lastErrorCode: errorCode,
          syncStatus: blocked ? "blocked" : "pending",
        },
      })
    )
  );
};

export const requeueMissingProductEvents = async (): Promise<void> => {
  await prisma.transactionOutbox.updateMany({
    where: {
      eventType: "product_sale.completed",
      syncStatus: "blocked",
      lastErrorCode: "PRODUCT_NOT_FOUND",
    },
    data: {
      syncStatus: "pending",
      nextAttemptAt: new Date(),
      lastErrorCode: null,
    },
  });
};

const sendPendingEvents = async (rows: OutboxRow[]): Promise<void> => {
  const identified = rows.filter(hasInstallationIdentity);
  const missingIdentity = rows.filter((row) => !hasInstallationIdentity(row));
  if (missingIdentity.length) {
    for (const row of missingIdentity) {
      await prisma.transactionOutbox.updateMany({
        where: { eventId: row.eventId, syncStatus: "pending" },
        data: { syncStatus: "blocked", lastErrorCode: "IDENTITY_MISSING" },
      });
    }
  }
  if (!identified.length) return;

  let response: Response;
  let body: SyncResponse;
  try {
    response = await fetch(`${getCloudApiBase()}/api/sync/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: await createCloudDeviceAuthorization(),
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
          identified.some((row) => row.eventId === eventId)
      )
    : [];
  if (response.ok && body.status === "success") {
    if (acknowledged.length) {
      await prisma.transactionOutbox.updateMany({
        where: {
          eventId: { in: acknowledged },
          syncStatus: "pending",
        },
        data: {
          syncStatus: "acknowledged",
          acknowledgedAt: new Date(),
          lastErrorCode: null,
        },
      });
    }
    const unacknowledged = identified.filter(
      (row) => !acknowledged.includes(row.eventId)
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
  const permanentFailure = isPermanentSyncFailure(response.status, errorCode);
  await deferRows(identified, errorCode, permanentFailure);
}

export const runSyncWorkerOnce = async (): Promise<void> => {
  if (synchronizationRunning) return;
  synchronizationRunning = true;
  try {
    if (!(await isDeviceEnrolled())) return;
    if (Date.now() - lastConfigurationSyncAt >= SYNC_INTERVAL_MS) {
      lastConfigurationSyncAt = Date.now();
      try {
        await synchronizeConfiguration();
      } catch (error) {
        const diagnostic = getConfigurationSyncDiagnostic(error);
        console.warn(
          `[Sync] Configuration attempt failed [${diagnostic.code}]: ${diagnostic.message}${diagnostic.detailCode ? ` (detail: ${diagnostic.detailCode})` : ""}`
        );
      }
    }
    if (Date.now() - lastProductCatalogSyncAt >= SYNC_INTERVAL_MS) {
      lastProductCatalogSyncAt = Date.now();
      try {
        await synchronizeProductCatalog();
      } catch (error) {
        console.warn(
          `[Sync] Product catalog attempt failed (${error instanceof Error ? error.name : "unknown"}).`
        );
      }
    }
    await requeueMissingProductEvents();
    const pending = await prisma.transactionOutbox.findMany({
      where: {
        syncStatus: "pending",
        nextAttemptAt: { lte: new Date() },
      },
      orderBy: { sequence: "asc" },
      take: BATCH_SIZE,
      select: {
        eventId: true,
        sequence: true,
        attemptCount: true,
        payload: true,
      },
    });
    if (pending.length) await sendPendingEvents(pending);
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
