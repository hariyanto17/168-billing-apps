import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  verifyUserController,
  getAllUsersController,
  updateUserController,
  upsertUserController,
} from "./controller";

const router = Router();

router.get("/:uid/verify", catchAsync(verifyUserController));
router.get("/", catchAsync(getAllUsersController));
router.patch("/:uid", catchAsync(upsertUserController)); // Uses upsert for Firestore sync

export default router;
