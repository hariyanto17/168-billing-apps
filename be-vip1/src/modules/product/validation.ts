import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

export const productSchema = Joi.object({
    name: Joi.string().required(),
    description: Joi.string().allow('', null),
    price: Joi.number().min(0).required(),
    imageUrl: Joi.string().allow('', null),
    isAvailable: Joi.boolean().default(true),
    categoryId: Joi.string().allow(null),
});

export const updateProductSchema = Joi.object({
    name: Joi.string(),
    description: Joi.string().allow('', null),
    price: Joi.number().min(0),
    imageUrl: Joi.string().allow('', null),
    isAvailable: Joi.boolean(),
    categoryId: Joi.string().allow(null),
});

export const validateCreateProduct = validateRequest(productSchema);
export const validateUpdateProduct = validateRequest(updateProductSchema);
