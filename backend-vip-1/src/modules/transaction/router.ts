import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { createTransaction, getTransactions, getUnsyncedTransactions, syncTransaction } from "./controller";
import { validateCreateTransaction } from "./validation";

const router = Router();

router.post("/", validateCreateTransaction, catchAsync(createTransaction));
router.get("/", catchAsync(getTransactions));
router.get("/unsynced", catchAsync(getUnsyncedTransactions));
router.patch("/sync/:id", catchAsync(syncTransaction));

export default router;
