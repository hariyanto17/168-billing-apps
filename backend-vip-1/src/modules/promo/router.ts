import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  getAllPromosController,
  getPromoController,
  createPromoController,
  updatePromoController,
  deletePromoController,
  upsertPromoController,
} from "./controller";

const router = Router();

router.get("/", catchAsync(getAllPromosController));
router.get("/:id", catchAsync(getPromoController));
router.post("/", catchAsync(upsertPromoController)); // Uses upsert for Firestore sync
router.patch("/:id", catchAsync(updatePromoController));
router.delete("/:id", catchAsync(deletePromoController));

export default router;
