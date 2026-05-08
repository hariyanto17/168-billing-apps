import { Router } from "express";
import { authenticate } from "../../middleware/authMiddleware";
import { catchAsync } from "../../utils/catchAsyc";
import {
  getAllUsersController,
  updateFcmTokenController,
  upsertUserController,
  verifyUserController
} from "./controller";

const router = Router();

router.get("/:uid/verify", catchAsync(verifyUserController));
router.get("/", catchAsync(getAllUsersController));
router.patch("/:uid", catchAsync(upsertUserController)); // Uses upsert for Firestore sync
router.patch("/:uid/fcm-token", authenticate, catchAsync(updateFcmTokenController)); // Update FCM token for cashierCafe

export default router;
