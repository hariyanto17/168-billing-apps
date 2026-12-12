import { Request, Response, Router } from "express";
import { prisma } from "../db/prisma";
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
      const groups = await prisma.transactionOutbox.groupBy({
        by: ["syncStatus"],
        _count: { _all: true },
        _max: { lastAttemptedAt: true },
      });
      const status = {
        pending: 0,
        acknowledged: 0,
        blocked: 0,
        lastAttemptedAt: null as Date | null,
        lastErrorCode: null as string | null,
      };
      let latestStatus: string | null = null;
      for (const group of groups) {
        if (group.syncStatus === "pending") status.pending = group._count._all;
        if (group.syncStatus === "acknowledged") {
          status.acknowledged = group._count._all;
        }
        if (group.syncStatus === "blocked") status.blocked = group._count._all;
        const attemptedAt = group._max.lastAttemptedAt;
        if (
          attemptedAt &&
          (!status.lastAttemptedAt || attemptedAt > status.lastAttemptedAt)
        ) {
          status.lastAttemptedAt = attemptedAt;
          latestStatus = group.syncStatus;
        }
      }
      if (latestStatus) {
        const latestError = await prisma.transactionOutbox.findFirst({
          where: {
            syncStatus: latestStatus,
            lastErrorCode: { not: null },
          },
          orderBy: { lastAttemptedAt: "desc" },
          select: { lastErrorCode: true },
        });
        status.lastErrorCode = latestError?.lastErrorCode ?? null;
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
