import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { getWhatsAppStatus, sendMessage } from "./controller";

const router = Router();

router.get("/status", catchAsync(getWhatsAppStatus));
router.post("/send", catchAsync(sendMessage));

export default router;
