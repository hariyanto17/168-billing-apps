import Joi from "joi";
import { generalJoiMessage } from "../../utils/generalJoiMessage";
import { validateRequest } from "../../utils/validateRequest";

const createSuggestionSchema = Joi.object({
    name: Joi.string().allow('').optional().messages(generalJoiMessage),
    suggestion: Joi.string().required().messages(generalJoiMessage),
    createIn: Joi.string().valid('umum', 'admin', 'employee').optional().messages(generalJoiMessage),
});

const updateSuggestionSchema = Joi.object({
    status: Joi.string().valid('I', 'G', 'B', 'D').required().messages(generalJoiMessage),
});

export const validateCreateSuggestion = validateRequest(createSuggestionSchema);
export const validateUpdateSuggestion = validateRequest(updateSuggestionSchema);
