import { NextFunction, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { ControlRequest } from "../../utils/interface";
import { responseHandler } from "../../utils/responeHandler";
import { controlService } from "./services";

export const control = async (
  req: ControlRequest,
  res: Response,
  next: NextFunction,
) => {
  const result = await controlService(req.body);

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.ok(res, result, "Relay berhasil dikontrol");
};
