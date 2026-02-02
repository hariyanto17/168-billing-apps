import Joi from "joi";
import { generalJoiMessage } from "../../utils/generalJoiMessage";
import { validateRequest } from "../../utils/validateRequest";

const createTransactionSchema = Joi.object({
  id: Joi.string().uuid().optional().messages(generalJoiMessage),
  createBy: Joi.string().required().messages(generalJoiMessage),
  customerName: Joi.string().required().messages(generalJoiMessage),
  switch: Joi.number().integer().required().messages(generalJoiMessage),
  startTime: Joi.date().required().messages(generalJoiMessage),
  endTime: Joi.date().required().messages(generalJoiMessage),
  durationSeconds: Joi.number()
    .integer()
    .required()
    .messages(generalJoiMessage),
  paymentType: Joi.string().required().messages(generalJoiMessage),
  transactionType: Joi.string().required().messages(generalJoiMessage),
  paymentOption: Joi.string().required().messages(generalJoiMessage),
  selectedPromoId: Joi.string()
    .uuid()
    .optional()
    .allow(null)
    .messages(generalJoiMessage),
  totalAmount: Joi.number().integer().required().messages(generalJoiMessage),
  pricingType: Joi.string().required().messages(generalJoiMessage),
  promoName: Joi.string().optional().allow(null).messages(generalJoiMessage),
  note: Joi.string().optional().allow(null).messages(generalJoiMessage),
  previousTransactionId: Joi.string()
    .uuid()
    .optional()
    .allow(null)
    .messages(generalJoiMessage),
  relatedTransactionId: Joi.string().required().messages(generalJoiMessage),
  tableNumber: Joi.string().required().messages(generalJoiMessage),
  syncStatus: Joi.boolean().optional().messages(generalJoiMessage),
});

export const validateCreateTransaction = validateRequest(
  createTransactionSchema,
);
