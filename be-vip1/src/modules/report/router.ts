import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { sendDailyReportHandler } from "./controller";

const router = Router();

router.post("/daily", catchAsync(sendDailyReportHandler));

export default router;
