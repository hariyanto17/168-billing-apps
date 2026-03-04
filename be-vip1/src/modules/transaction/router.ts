import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  createTransaction,
  getTransactions,
  getUnpaidTransactions,
  getTransactionById,
  updateTransactionPayment,
  processSplitPayment,
} from "./controller";
import { validateCreateTransaction } from "./validation";

const router = Router();

router.post("/", validateCreateTransaction, catchAsync(createTransaction));
router.get("/", catchAsync(getTransactions));
router.get("/unpaid", catchAsync(getUnpaidTransactions));
router.get("/:id", catchAsync(getTransactionById));
router.patch("/:id/payment", catchAsync(updateTransactionPayment));
router.post("/:id/split-payment", catchAsync(processSplitPayment));

export default router;
