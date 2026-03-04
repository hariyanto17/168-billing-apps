import Joi from "joi";
import { validateRequest } from "../../utils/validateRequest";

const createReservationSchema = Joi.object({
  autoTurnOn: Joi.boolean().required(),
  createBy: Joi.string().required(),
  customerName: Joi.string().required(),
  phoneNumber: Joi.string().required(),
  startTime: Joi.number().required(),
  tableId: Joi.string().required(),
  totalHours: Joi.number().positive().required(),
  location: Joi.string().optional(),
  notes: Joi.string().optional(),
});

export const validateCreateReservation = validateRequest(createReservationSchema);
