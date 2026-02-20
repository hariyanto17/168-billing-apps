import Joi from "joi";

export const validateCreateTablePrice = Joi.object({
    tableId: Joi.string().required(),
    pricingTierId: Joi.string().required(),
}).required();

export const validateUpdateTablePrice = Joi.object({
    pricingTierId: Joi.string().required(),
}).required();

export const validateGetTablePricesByTableId = Joi.object({
    tableId: Joi.string().required(),
}).required();