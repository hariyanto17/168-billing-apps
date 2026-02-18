import Joi from "joi";
import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";

const createReservationSchema = Joi.object({
  autoTurnOn: Joi.boolean().required(),
  createBy: Joi.string().required(),
  customerName: Joi.string().required(),
  phoneNumber: Joi.string().required(),
  startTime: Joi.date().required(),
  tableId: Joi.string().required(),
  totalHours: Joi.number().positive().required(),
  notes: Joi.string().optional(),
});

export const validateCreateReservation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await createReservationSchema.validateAsync(req.body);
    next();
  } catch (error) {
    const message = (error as any).details[0].message;
    next(new AppError(message, 400 as any));
  }
};
