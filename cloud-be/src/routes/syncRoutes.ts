import { Request, Response, Router } from "express";
import {
  requireCloudAuth,
  requireCloudPermission,
  requireLocalCloudSharedSecret,
} from "../middleware/auth";
import {
  getCloudSalesReport,
  ingestTransactionEvents,
  SyncError,
} from "../services/syncService";
import {
  acknowledgeConfigurationRelease,
  ConfigurationError,
  getConfigurationForLocalInstallation,
  getLatestConfigurationRelease,
  publishConfigurationRelease,
} from "../services/configurationService";
import { CloudPrincipal } from "../services/authService";
import { RELAY_COUNT } from "../config/constants";

const router = Router();
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const getSyncEventIds = (body: unknown): string[] => {
  if (!isRecord(body) || !Array.isArray(body.events)) return [];
  return body.events
    .map((event) => (isRecord(event) ? event.eventId : undefined))
    .filter((eventId): eventId is string =>
      typeof eventId === "string" && uuidPattern.test(eventId)
    )
    .slice(0, 50);
};

const getSafePrismaDetails = (error: unknown): Record<string, unknown> => {
  if (!isRecord(error)) return {};
  const details: Record<string, unknown> = {};
  if (typeof error.code === "string") details.prismaCode = error.code;
  if (!isRecord(error.meta)) return details;

  for (const key of ["target", "modelName", "field_name", "constraint"]) {
    const value = error.meta[key];
    if (typeof value === "string") {
      details[key] = value.slice(0, 128);
    } else if (Array.isArray(value)) {
      details[key] = value
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.slice(0, 128))
        .slice(0, 16);
    }
  }
  return details;
};

router.get(
  "/configuration/table-limit",
  requireCloudAuth,
  requireCloudPermission("pricing:manage"),
  (_request: Request, response: Response) => {
    response.json({
      status: "success",
      message: "Table limit loaded.",
      data: { maxTableCount: RELAY_COUNT },
      meta: {},
    });
  }
);

const sendSyncError = (
  response: Response,
  error: unknown,
  fallback: string,
  eventIds: string[] = []
): void => {
  const apiError =
    error instanceof SyncError || error instanceof ConfigurationError
      ? error
      : new SyncError("SYNC_UNAVAILABLE", fallback, 503);
  if (!(error instanceof SyncError) && !(error instanceof ConfigurationError)) {
    console.error("[Sync] Request failed.", {
      errorType: error instanceof Error ? error.name : "unknown",
      ...getSafePrismaDetails(error),
      ...(eventIds.length > 0 ? { eventIds } : {}),
    });
  }
  response.status(apiError.httpStatus).json({
    status: "error",
    code: apiError.code,
    message: apiError.message,
    data: null,
    meta: {},
  });
};

router.post(
  "/sync/events",
  requireLocalCloudSharedSecret,
  async (request: Request, response: Response) => {
    try {
      const result = await ingestTransactionEvents(
        request.body?.events
      );
      response.json({
        status: "success",
        message: "Synchronization events accepted.",
        data: result,
        meta: {},
      });
    } catch (error) {
      sendSyncError(
        response,
        error,
        "Synchronization ingestion failed.",
        getSyncEventIds(request.body)
      );
    }
  }
);

router.post(
  "/configuration/releases",
  requireCloudAuth,
  requireCloudPermission("pricing:manage"),
  async (request: Request, response: Response) => {
    try {
      const principal = request.cloudPrincipal;
      if (!principal) {
        throw new ConfigurationError(
          "UNAUTHORIZED",
          "A Cloud administrator session is required.",
          401
        );
      }
      const release = await publishConfigurationRelease(
        principal,
        request.body?.configuration
      );
      response.status(201).json({
        status: "success",
        message: "Configuration release published.",
        data: release,
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Configuration release could not be published.");
    }
  }
);

router.get(
  "/configuration/releases/latest",
  requireCloudAuth,
  requireCloudPermission("pricing:manage"),
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Latest configuration release loaded.",
        data: { release: await getLatestConfigurationRelease() },
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Configuration release is unavailable.");
    }
  }
);

router.get(
  "/sync/configuration",
  requireLocalCloudSharedSecret,
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Configuration release loaded.",
        data: await getConfigurationForLocalInstallation(),
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Configuration synchronization failed.");
    }
  }
);

router.post(
  "/sync/configuration/ack",
  requireLocalCloudSharedSecret,
  async (request: Request, response: Response) => {
    const { releaseId, payloadSha256 } = request.body ?? {};
    if (
      typeof releaseId !== "string" ||
      !uuidPattern.test(releaseId) ||
      typeof payloadSha256 !== "string" ||
      !/^[0-9a-f]{64}$/i.test(payloadSha256)
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_CONFIGURATION_ACK",
        message: "A valid release ID and SHA-256 digest are required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      await acknowledgeConfigurationRelease(
        releaseId,
        payloadSha256.toLowerCase()
      );
      response.json({
        status: "success",
        message: "Configuration release acknowledged.",
        data: { acknowledged: true, releaseId },
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Configuration acknowledgment failed.");
    }
  }
);

router.get(
  "/reports/sales",
  requireCloudAuth,
  requireCloudPermission("reports:read"),
  async (request: Request, response: Response) => {
    const principal = request.cloudPrincipal as CloudPrincipal;
    const fromValue = request.query.from;
    const toValue = request.query.to;
    if (
      typeof fromValue !== "string" ||
      typeof toValue !== "string" ||
      fromValue.length > 64 ||
      toValue.length > 64
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_REPORT_RANGE",
        message: "A valid date range is required.",
        data: null,
        meta: {},
      });
      return;
    }
    const from = new Date(fromValue);
    const to = new Date(toValue);
    const range = to.getTime() - from.getTime();
    if (
      !Number.isFinite(from.getTime()) ||
      !Number.isFinite(to.getTime()) ||
      range <= 0 ||
      range > 366 * 24 * 60 * 60 * 1000
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_REPORT_RANGE",
        message: "The report range must be positive and no longer than 366 days.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      if (!principal.isActive || principal.role !== "admin") {
        throw new SyncError(
          "FORBIDDEN",
          "This operation is not allowed.",
          403
        );
      }
      const data = await getCloudSalesReport(from, to);
      response.json({
        status: "success",
        message: "Sales report loaded.",
        data,
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Sales report is unavailable.");
    }
  }
);

export default router;
