import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

const productOrderItemSchema = Joi.object({
    productId: Joi.string().required(),
    quantity: Joi.number().min(1).required(),
    price: Joi.number().min(0).required(),
});

export const productOrderSchema = Joi.object({
    tableId: Joi.string().required(),
    note: Joi.string().allow('', null),
    items: Joi.array().items(productOrderItemSchema).min(1).required(),
});

export const updateStatusSchema = Joi.object({
    status: Joi.string().valid('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled').required(),
});

export const validateCreateProductOrder = validateRequest(productOrderSchema);
export const validateUpdateStatus = validateRequest(updateStatusSchema);
