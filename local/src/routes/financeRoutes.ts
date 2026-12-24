import { Request, Response, Router } from "express";
import { requireLocalAuth } from "../middleware/auth";
import { authorizeLocalAction } from "../services/authService";
import {
  FinanceSummaryError,
  printFinanceDailySummary,
} from "../services/financeSummary";

const router = Router();

router.post(
  "/finance/daily-summary/print",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        response.status(401).json({
          status: "error",
          code: "UNAUTHORIZED",
          message: "A Local session is required.",
          data: null,
          meta: {},
        });
        return;
      }
      if (
        principal.role !== "employee" &&
        !(await authorizeLocalAction(principal, "reports:read"))
      ) {
        response.status(403).json({
          status: "error",
          code: "FORBIDDEN",
          message: "This operation is not allowed by the current Local authorization.",
          data: null,
          meta: {},
        });
        return;
      }
      const summary = await printFinanceDailySummary(
        principal,
        request.body?.date
      );
      response.json({
        status: "success",
        message: "Daily finance summary printed.",
        data: summary,
        meta: {},
      });
    } catch (error) {
      if (error instanceof FinanceSummaryError) {
        response.status(error.httpStatus).json({
          status: "error",
          code: error.code,
          message: error.message,
          data: null,
          meta: {},
        });
        return;
      }
      console.error(
        `[Finance] Daily summary print failed (${error instanceof Error ? error.name : "unknown"}).`
      );
      response.status(503).json({
        status: "error",
        code: "FINANCE_SUMMARY_UNAVAILABLE",
        message: "Daily finance summary could not be printed.",
        data: null,
        meta: {},
      });
    }
  }
);

export default router;
