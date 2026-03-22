import { Request, Response, NextFunction } from "express";
import {
  getAllTables,
  getTableById,
  createTable,
  updateTable,
  deleteTable,
  upsertTable,
  getTableBySwitchAndType,
} from "./services";
import { AppError } from "../../utils/errorHandler";

export const getAllTablesController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const tables = await getAllTables();
    res.status(200).json({
      success: true,
      data: tables,
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to fetch tables"));
  }
};

export const getTableController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const table = await getTableById(id);
    if (!table) {
      return next(new AppError("NOT_FOUND", "Table not found"));
    }
    res.status(200).json({
      success: true,
      data: table,
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to fetch table"));
  }
};

export const createTableController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const table = await createTable(req.body);
    res.status(201).json({
      success: true,
      data: table,
      message: "Table created successfully",
    });
  } catch (error: any) {
    if (error.code === "P2002") {
      return next(
        new AppError("CONFLICT", "Table with this name already exists"),
      );
    }
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to create table"));
  }
};

export const updateTableController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const table = await updateTable(id, req.body);
    res.status(200).json({
      success: true,
      data: table,
      message: "Table updated successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to update table"));
  }
};

export const deleteTableController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    await deleteTable(id);
    res.status(200).json({
      success: true,
      message: "Table deleted successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to delete table"));
  }
};

/**
 * Upsert table - used for Firestore sync
 * If table doesn't exist, creates with provided data
 * If table exists, updates with provided data
 */
export const upsertTableController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const table = await upsertTable(id, req.body);
    res.status(200).json({
      success: true,
      data: table,
      message: "Table synced successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to sync table"));
  }
};

/**
 * Get table by switch number and location type
 * Used for Firestore migration to resolve tableId
 */
export const getTableBySwitchAndTypeController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { switch: switchNum, type } = req.query as { switch: string; type: string };

    if (!switchNum || !type) {
      return next(new AppError("BAD_REQUEST", "Missing required query params: switch and type"));
    }

    const table = await getTableBySwitchAndType(parseInt(switchNum, 10), type);

    if (!table) {
      return res.status(200).json({
        success: true,
        data: null,
        message: "Table not found",
      });
    }

    res.status(200).json({
      success: true,
      data: table,
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to fetch table"));
  }
};
