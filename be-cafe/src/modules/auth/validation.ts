import Joi from "joi";
import { generalJoiMessage } from "../../utils/generalJoiMessage";
import { validateRequest } from "../../utils/validateRequest";

const loginSchema = Joi.object({
  email: Joi.string().email().required().messages(generalJoiMessage),
  password: Joi.string().min(6).required().messages(generalJoiMessage),
  fcmToken: Joi.string().required().messages(generalJoiMessage),
});

const registerSchema = Joi.object({
  name: Joi.string().min(3).required().messages(generalJoiMessage),
  email: Joi.string().email().required().messages(generalJoiMessage),
  password: Joi.string().min(6).required().messages(generalJoiMessage),
  role: Joi.string().valid('admin', 'waitersCafe', 'cashierCafe').optional().messages(generalJoiMessage),
  fcmToken: Joi.string().required().messages(generalJoiMessage),
  isActive: Joi.boolean().optional().messages(generalJoiMessage),
});

export const validateRegister = validateRequest(registerSchema);
export const validateLogin = validateRequest(loginSchema);
