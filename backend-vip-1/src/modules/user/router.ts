import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  verifyUserController,
  getAllUsersController,
  updateUserController,
} from "./controller";

const router = Router();

router.get("/:uid/verify", catchAsync(verifyUserController));
router.get("/", catchAsync(getAllUsersController));
router.patch("/:uid", catchAsync(updateUserController));

export default router;
