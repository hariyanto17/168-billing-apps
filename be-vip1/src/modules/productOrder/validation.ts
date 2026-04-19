import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

const productOrderItemSchema = Joi.object({
    productId: Joi.string().required(),
    quantity: Joi.number().min(1).required(),
    price: Joi.number().min(0).required(),
});

export const productOrderSchema = Joi.object({
    tableId: Joi.string().required(),
    customerName: Joi.string().allow('', null),
    note: Joi.string().allow('', null),
    paymentType: Joi.string().valid('tunai', 'qris', 'bb').default('tunai'),
    items: Joi.array().items(productOrderItemSchema).min(1).required(),
});

export const validateCreateProductOrder = validateRequest(productOrderSchema);