import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

const kitchenSchema = Joi.object({
    name: Joi.string().required(),
    isActive: Joi.boolean().default(true),
});

const updateKitchenSchema = Joi.object({
    name: Joi.string(),
    isActive: Joi.boolean(),
});

export const validateCreateKitchen = validateRequest(kitchenSchema);
export const validateUpdateKitchen = validateRequest(updateKitchenSchema);