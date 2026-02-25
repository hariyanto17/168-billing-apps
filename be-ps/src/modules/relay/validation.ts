import Joi from "joi";
import { generalJoiMessage } from "../../utils/generalJoiMessage";
import { validateRequest } from "../../utils/validateRequest";

// Simple validation - VIP-2 handles all timer logic, VIP-1 only controls relay hardware
const controlSchema = Joi.object({
  relay: Joi.number().min(1).required().messages(generalJoiMessage),
  on: Joi.boolean().required().messages(generalJoiMessage),
});

export const validateControl = validateRequest(controlSchema);
