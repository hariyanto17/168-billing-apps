import { Router, Request, Response } from "express";
import { ReservationService } from "./reservation.service";
import {
  CreateReservationDto,
  UpdateReservationDto,
  ReservationQuery,
} from "./reservation.dto";

const router = Router();
const service = new ReservationService();

// Create reservation
router.post("/", async (req: Request, res: Response) => {
  try {
    const data: CreateReservationDto = req.body;

    // Validation
    if (
      !data.customerName ||
      !data.location ||
      !data.createBy ||
      data.startTime === undefined ||
      data.tableNumber === undefined ||
      data.totalHours === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    const reservation = await service.createReservation(data);

    return res.status(201).json({
      success: true,
      message: "Reservation created successfully",
      data: reservation,
    });
  } catch (error) {
    console.error("Error creating reservation:", error);
    return res.status(500).json({
      success: false,
      message: "Error creating reservation",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Get all reservations with optional filters
router.get("/", async (req: Request, res: Response) => {
  try {
    const query: ReservationQuery = {
      status: req.query.status as string,
      date: req.query.date as string,
      createBy: req.query.createBy as string,
      tableNumber: req.query.tableNumber
        ? Number(req.query.tableNumber)
        : undefined,
    };

    const reservations = await service.getAllReservations(query);

    return res.status(200).json({
      success: true,
      data: reservations,
      count: reservations.length,
    });
  } catch (error) {
    console.error("Error fetching reservations:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching reservations",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Get active reservations (pending + active)
router.get("/active", async (req: Request, res: Response) => {
  try {
    const reservations = await service.getActiveReservations();

    return res.status(200).json({
      success: true,
      data: reservations,
      count: reservations.length,
    });
  } catch (error) {
    console.error("Error fetching active reservations:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching active reservations",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Get reservation by ID
router.get("/:id", async (req: Request, res: Response) => {
  try {
    const reservation = await service.getReservationById(
      req.params.id as string,
    );

    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: "Reservation not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: reservation,
    });
  } catch (error) {
    console.error("Error fetching reservation:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching reservation",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Update reservation
router.put("/:id", async (req: Request, res: Response) => {
  try {
    const data: UpdateReservationDto = req.body;

    const reservation = await service.updateReservation(
      req.params.id as string,
      data,
    );

    return res.status(200).json({
      success: true,
      message: "Reservation updated successfully",
      data: reservation,
    });
  } catch (error) {
    console.error("Error updating reservation:", error);
    return res.status(500).json({
      success: false,
      message: "Error updating reservation",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Cancel reservation
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const reservation = await service.cancelReservation(
      req.params.id as string,
    );

    return res.status(200).json({
      success: true,
      message: "Reservation cancelled successfully",
      data: reservation,
    });
  } catch (error) {
    console.error("Error cancelling reservation:", error);
    return res.status(500).json({
      success: false,
      message: "Error cancelling reservation",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Mark as active
router.patch("/:id/active", async (req: Request, res: Response) => {
  try {
    const reservation = await service.markReservationAsActive(
      req.params.id as string,
    );

    return res.status(200).json({
      success: true,
      message: "Reservation marked as active",
      data: reservation,
    });
  } catch (error) {
    console.error("Error marking reservation as active:", error);
    return res.status(500).json({
      success: false,
      message: "Error marking reservation as active",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Mark as completed
router.patch("/:id/completed", async (req: Request, res: Response) => {
  try {
    const reservation = await service.markReservationAsCompleted(
      req.params.id as string,
    );

    return res.status(200).json({
      success: true,
      message: "Reservation marked as completed",
      data: reservation,
    });
  } catch (error) {
    console.error("Error marking reservation as completed:", error);
    return res.status(500).json({
      success: false,
      message: "Error marking reservation as completed",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

export default router;
