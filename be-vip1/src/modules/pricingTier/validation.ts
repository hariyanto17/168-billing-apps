import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

export const pricingTierSchema = Joi.object({
    name: Joi.string().required(),
    fromHour: Joi.number().min(0).max(23).required(),
    toHour: Joi.number().min(0).max(23).required(),
    price: Joi.number().min(0).required(),
});

export const validateCreatePricingTier = validateRequest(pricingTierSchema);