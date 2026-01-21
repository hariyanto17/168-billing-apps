import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { createTransaction } from "./controller";
import { validateCreateTransaction } from "./validation";

const router = Router();

router.post("/", validateCreateTransaction, catchAsync(createTransaction));
router.get("/", catchAsync(createTransaction));
router.patch("sync/:id", catchAsync(createTransaction));

export default router;
