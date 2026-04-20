import Joi from 'joi';
import { validateRequest } from '../../utils/validateRequest';

interface OrderItem {
    productId: string;
    productName?: string;
    quantity: number;
    price: number;
    status?: string;
}

interface CafeOrderData {
    id: string;
    customerName: string;
    tableName: string;
    paymentType: 'tunai' | 'qris' | 'bb';
    status: string;
    totalAmount: number;
    createdAt: string;
    updatedAt: string;
    note?: string;
    orderItems: OrderItem[];
}

export const cafeOrderSchema = Joi.object({
    id: Joi.string().required(),
    customerName: Joi.string().required(),
    tableName: Joi.string().required(),
    paymentType: Joi.string().valid('tunai', 'qris', 'bb').required(),
    status: Joi.string().required(),
    totalAmount: Joi.number().min(0).required(),
    createdAt: Joi.string().isoDate().required(),
    updatedAt: Joi.string().isoDate().required(),
    note: Joi.string().allow('', null),
    orderItems: Joi.array().items(
        Joi.object({
            productId: Joi.string().required(),
            productName: Joi.string(),
            quantity: Joi.number().min(1).required(),
            price: Joi.number().min(0).required(),
            status: Joi.string(),
        })
    ).min(1).required(),
});

export const validateCafeOrderData = validateRequest(cafeOrderSchema);

export type { CafeOrderData, OrderItem };
