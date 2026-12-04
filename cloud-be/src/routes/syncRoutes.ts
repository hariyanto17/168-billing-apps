import { Request, Response, Router } from "express";
import {
  requireActiveSyncNode,
  requireCloudAuth,
  requireCloudPermission,
  requireSyncNode,
} from "../middleware/auth";
import {
  getCloudSalesReport,
  ingestTransactionEvents,
  SyncError,
} from "../services/syncService";
import {
  acknowledgeConfigurationRelease,
  ConfigurationError,
  getConfigurationForSyncNode,
  getLatestConfigurationRelease,
  publishConfigurationRelease,
} from "../services/configurationService";
import { CloudPrincipal } from "../services/authService";
import { MAX_TABLE_COUNT } from "../config/constants";

const router = Router();
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

router.get(
  "/configuration/table-limit",
  requireCloudAuth,
  requireCloudPermission("pricing:manage"),
  (_request: Request, response: Response) => {
    response.json({
      status: "success",
      message: "Table limit loaded.",
      data: { maxTableCount: MAX_TABLE_COUNT },
      meta: {},
    });
  }
);

const sendSyncError = (
  response: Response,
  error: unknown,
  fallback: string
): void => {
  const apiError =
    error instanceof SyncError || error instanceof ConfigurationError
      ? error
      : new SyncError("SYNC_UNAVAILABLE", fallback, 503);
  if (!(error instanceof SyncError) && !(error instanceof ConfigurationError)) {
    console.error(
      `[Sync] Request failed (${error instanceof Error ? error.name : "unknown"}).`
    );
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
  requireSyncNode,
  requireActiveSyncNode,
  async (request: Request, response: Response) => {
    try {
      if (!request.syncNodeId) {
        throw new SyncError("SYNC_NODE_UNAUTHORIZED", "Device credentials are required.", 401);
      }
      const result = await ingestTransactionEvents(
        request.syncNodeId,
        request.body?.events
      );
      response.json({
        status: "success",
        message: "Synchronization events accepted.",
        data: result,
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Synchronization ingestion failed.");
    }
  }
);

router.post(
  "/configuration/releases",
  requireCloudAuth,
  requireCloudPermission("pricing:manage"),
  async (request: Request, response: Response) => {
    const { branchId, configuration } = request.body ?? {};
    if (typeof branchId !== "string" || !uuidPattern.test(branchId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_BRANCH_ID",
        message: "A valid branch ID is required.",
        data: null,
        meta: {},
      });
      return;
    }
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
        branchId,
        configuration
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
  async (request: Request, response: Response) => {
    const branchId = request.query.branchId;
    if (typeof branchId !== "string" || !uuidPattern.test(branchId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_BRANCH_ID",
        message: "A valid branch ID is required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      const principal = request.cloudPrincipal;
      if (!principal) {
        throw new ConfigurationError(
          "UNAUTHORIZED",
          "A Cloud administrator session is required.",
          401
        );
      }
      response.json({
        status: "success",
        message: "Latest configuration release loaded.",
        data: {
          release: await getLatestConfigurationRelease(principal, branchId),
        },
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Configuration release is unavailable.");
    }
  }
);

router.get(
  "/sync/configuration",
  requireSyncNode,
  requireActiveSyncNode,
  async (request: Request, response: Response) => {
    try {
      if (!request.syncNodeId) {
        throw new ConfigurationError(
          "SYNC_NODE_UNAUTHORIZED",
          "Device credentials are required.",
          401
        );
      }
      response.json({
        status: "success",
        message: "Configuration release loaded.",
        data: await getConfigurationForSyncNode(request.syncNodeId),
        meta: {},
      });
    } catch (error) {
      sendSyncError(response, error, "Configuration synchronization failed.");
    }
  }
);

router.post(
  "/sync/configuration/ack",
  requireSyncNode,
  requireActiveSyncNode,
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
      if (!request.syncNodeId) {
        throw new ConfigurationError(
          "SYNC_NODE_UNAUTHORIZED",
          "Device credentials are required.",
          401
        );
      }
      await acknowledgeConfigurationRelease(
        request.syncNodeId,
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
    const branchId = request.query.branchId;
    const fromValue = request.query.from;
    const toValue = request.query.to;
    if (
      (branchId !== undefined &&
        (typeof branchId !== "string" || !uuidPattern.test(branchId))) ||
      typeof fromValue !== "string" ||
      typeof toValue !== "string" ||
      fromValue.length > 64 ||
      toValue.length > 64
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_REPORT_RANGE",
        message: "A valid date range and optional branch ID are required.",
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
      if (!principal.organizationId) {
        throw new SyncError(
          "ORGANIZATION_NOT_MAPPED",
          "This administrator has not been assigned to an organization.",
          403
        );
      }
      const data = await getCloudSalesReport(
        principal.organizationId,
        typeof branchId === "string" ? branchId : null,
        from,
        to
      );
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
