import { Request, Response, NextFunction } from "express";
import {
  getAllPromos,
  getPromoById,
  createPromo,
  updatePromo,
  deletePromo,
  upsertPromo,
} from "./services";
import { AppError } from "../../utils/errorHandler";

export const getAllPromosController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const promos = await getAllPromos();
    res.status(200).json({
      success: true,
      data: promos,
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to fetch promos"));
  }
};

export const getPromoController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const promo = await getPromoById(id);
    if (!promo) {
      return next(new AppError("NOT_FOUND", "Promo not found"));
    }
    res.status(200).json({
      success: true,
      data: promo,
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to fetch promo"));
  }
};

export const createPromoController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const promo = await createPromo(req.body);
    res.status(201).json({
      success: true,
      data: promo,
      message: "Promo created successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to create promo"));
  }
};

export const updatePromoController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const promo = await updatePromo(id, req.body);
    res.status(200).json({
      success: true,
      data: promo,
      message: "Promo updated successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to update promo"));
  }
};

export const deletePromoController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    await deletePromo(id);
    res.status(200).json({
      success: true,
      message: "Promo deleted successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to delete promo"));
  }
};

/**
 * Upsert promo - used for Firestore sync
 * If promo doesn't exist, creates with provided data
 * If promo exists, updates with provided data
 */
export const upsertPromoController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const promo = await upsertPromo(id, req.body);
    res.status(200).json({
      success: true,
      data: promo,
      message: "Promo synced successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to sync promo"));
  }
};
