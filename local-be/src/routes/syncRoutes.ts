import { Request, Response, Router } from "express";
import { pool } from "../db/pool";
import { requireLocalAuth } from "../middleware/auth";
import { getActiveConfiguration } from "../services/configurationSync";

const router = Router();

router.get(
  "/configuration",
  requireLocalAuth,
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Active branch configuration loaded.",
        data: { release: await getActiveConfiguration() },
        meta: {},
      });
    } catch (error) {
      console.error(
        `[Configuration] Local query failed (${error instanceof Error ? error.name : "unknown"}).`
      );
      response.status(503).json({
        status: "error",
        code: "CONFIGURATION_UNAVAILABLE",
        message: "Active branch configuration is unavailable.",
        data: null,
        meta: {},
      });
    }
  }
);

router.get(
  "/promos",
  requireLocalAuth,
  async (_request: Request, response: Response) => {
    try {
      const release = await getActiveConfiguration();
      response.json({
        status: "success",
        message: "Active branch promotions loaded.",
        data: release?.configuration.promos ?? [],
        meta: {},
      });
    } catch (error) {
      console.error(
        `[Promotions] Local query failed (${error instanceof Error ? error.name : "unknown"}).`
      );
      response.status(503).json({
        status: "error",
        code: "PROMOTIONS_UNAVAILABLE",
        message: "Local promotions are unavailable.",
        data: null,
        meta: {},
      });
    }
  }
);

router.get(
  "/sync/status",
  requireLocalAuth,
  async (_request: Request, response: Response) => {
    try {
      const result = await pool.query<{
        sync_status: string;
        count: number;
        last_attempted_at: Date | null;
        last_error_code: string | null;
      }>(
        `SELECT sync_status, COUNT(*)::integer AS count,
                MAX(last_attempted_at) AS last_attempted_at,
                (ARRAY_AGG(last_error_code ORDER BY last_attempted_at DESC)
                  FILTER (WHERE last_error_code IS NOT NULL))[1] AS last_error_code
         FROM transaction_outbox
         GROUP BY sync_status`
      );
      const status = {
        pending: 0,
        acknowledged: 0,
        blocked: 0,
        lastAttemptedAt: null as Date | null,
        lastErrorCode: null as string | null,
      };
      for (const row of result.rows) {
        if (row.sync_status === "pending") status.pending = row.count;
        if (row.sync_status === "acknowledged") status.acknowledged = row.count;
        if (row.sync_status === "blocked") status.blocked = row.count;
        if (
          row.last_attempted_at &&
          (!status.lastAttemptedAt ||
            row.last_attempted_at > status.lastAttemptedAt)
        ) {
          status.lastAttemptedAt = row.last_attempted_at;
          status.lastErrorCode = row.last_error_code;
        }
      }
      response.json({
        status: "success",
        message: "Synchronization status loaded.",
        data: status,
        meta: {},
      });
    } catch (error) {
      console.error(
        `[Sync] Status query failed (${error instanceof Error ? error.name : "unknown"}).`
      );
      response.status(503).json({
        status: "error",
        code: "SYNC_STATUS_UNAVAILABLE",
        message: "Synchronization status is unavailable.",
        data: null,
        meta: {},
      });
    }
  }
);

export default router;
