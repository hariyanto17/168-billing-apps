import Joi from "joi";
import { generalJoiMessage } from "../../utils/generalJoiMessage";
import { validateRequest } from "../../utils/validateRequest";

const controlSchema = Joi.object({
  relayNumber: Joi.number().min(1).required().messages(generalJoiMessage),
  turnOn: Joi.boolean().required().messages(generalJoiMessage),
});

export const validateControl = validateRequest(controlSchema);
