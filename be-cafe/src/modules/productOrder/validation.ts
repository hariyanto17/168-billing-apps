import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

const productOrderItemSchema = Joi.object({
    productId: Joi.string().required(),
    quantity: Joi.number().min(1).required(),
    price: Joi.number().min(0).required(),
});

export const productOrderSchema = Joi.object({
    tableId: Joi.string(),
    tableName: Joi.string(),
    note: Joi.string().allow('', null),
    paymentType: Joi.string().valid('tunai', 'qris', 'bb').default('tunai'),
    items: Joi.array().items(productOrderItemSchema).min(1).required(),
}).or('tableId', 'tableName');

export const updateStatusSchema = Joi.object({
    status: Joi.string().valid('pending', 'preparing', 'ready', 'completed', 'cancelled').required(),
});

export const updatePaymentTypeSchema = Joi.object({
    paymentType: Joi.string().valid('tunai', 'qris', 'bb').required(),
});

export const updateSyncStatusSchema = Joi.object({
    syncStatus: Joi.boolean().required(),
});

export const validateCreateProductOrder = validateRequest(productOrderSchema);
export const validateUpdateStatus = validateRequest(updateStatusSchema);
export const validateUpdatePaymentType = validateRequest(updatePaymentTypeSchema);
export const validateUpdateSyncStatus = validateRequest(updateSyncStatusSchema);
