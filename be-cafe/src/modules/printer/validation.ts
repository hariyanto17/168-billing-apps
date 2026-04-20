import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

export const printCafeOrderSchema = Joi.object({
    id: Joi.string().required(),
});

export const validatePrintCafeOrder = validateRequest(printCafeOrderSchema);
