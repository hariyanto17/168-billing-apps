import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { validateLogin, validateRegister } from "./validation";
import { login, register } from "./controller";

const router = Router();

router.post("/login", validateLogin, catchAsync(login));
router.post("/register", validateRegister, catchAsync(register));

export default router;
