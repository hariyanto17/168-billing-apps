import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { control } from "./controller";
import { validateControl } from "./validation";

const router = Router();
router.post("/control", validateControl, catchAsync(control));
export default router;
