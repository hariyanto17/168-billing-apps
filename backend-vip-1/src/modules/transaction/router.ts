import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  createTransaction,
  getTransactions,
  getUnsyncedTransactions,
  syncTransaction,
  getUnpaidTransactions,
  getTransactionById,
  updateTransactionPayment,
} from "./controller";
import { validateCreateTransaction } from "./validation";

const router = Router();

router.post("/", validateCreateTransaction, catchAsync(createTransaction));
router.get("/", catchAsync(getTransactions));
router.get("/unpaid", catchAsync(getUnpaidTransactions));
router.get("/unsynced", catchAsync(getUnsyncedTransactions));
router.get("/:id", catchAsync(getTransactionById));
router.patch("/sync/:id", catchAsync(syncTransaction));
router.patch("/:id/payment", catchAsync(updateTransactionPayment));

export default router;
