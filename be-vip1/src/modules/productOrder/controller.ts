import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import * as productOrderService from "./services";

export const createProductOrder = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productOrderService.createProductOrder(req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.created(
        res,
        result,
        "Pesanan produk berhasil dibuat",
    );
};