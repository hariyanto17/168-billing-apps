import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  createReservation,
  getAllReservations,
  getActiveReservations,
  getReservationById,
  updateReservation,
  cancelReservation,
  deleteReservation,
  markReservationAsActive,
  markReservationAsCompleted,
} from "./controller";
import { validateCreateReservation } from "./validation";

const router = Router();

router.post("/", validateCreateReservation, catchAsync(createReservation));
router.get("/", catchAsync(getAllReservations));
router.get("/active", catchAsync(getActiveReservations));
router.get("/:id", catchAsync(getReservationById));
router.put("/:id", catchAsync(updateReservation));
router.delete("/:id", catchAsync(deleteReservation));
router.patch("/:id/active", catchAsync(markReservationAsActive));
router.patch("/:id/completed", catchAsync(markReservationAsCompleted));

export default router;
