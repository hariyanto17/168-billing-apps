import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  deletePromoController,
  getAllPromosController,
  getPromoController,
  createPromoController,
  updatePromoController,
  upsertPromoController
} from "./controller";

const router = Router();

router.get("/", catchAsync(getAllPromosController));
router.get("/:id", catchAsync(getPromoController));
router.post("/", catchAsync(createPromoController));
router.patch("/:id", catchAsync(updatePromoController));
router.delete("/:id", catchAsync(deletePromoController));

export default router;
