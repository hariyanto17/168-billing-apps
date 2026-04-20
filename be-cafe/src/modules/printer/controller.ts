import { NextFunction, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import { printOrderToPrinter } from "./services";
import type { CafeOrderRequest } from "../../utils/interface";

export const printCafeOrder = async (
    req: CafeOrderRequest,
    res: Response,
    next: NextFunction,
) => {
    try {
        const orderData = req.body;

        const result = await printOrderToPrinter(orderData);

        return responseHandler.ok(
            res,
            result,
            "Berhasil mengirim data ke printer",
        );
    } catch (error) {
        if (error instanceof AppError) {
            next(error);
            return;
        }
        return responseHandler.error(res, error);
    }
};
