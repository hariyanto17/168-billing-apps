import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

export const productCategorySchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().allow('', null),
});

export const validateCreateProductCategory = validateRequest(productCategorySchema);
