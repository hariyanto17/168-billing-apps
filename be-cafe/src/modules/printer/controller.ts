import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import { printOrderToPrinter } from "./services";
import * as productOrderService from "../productOrder/services";

interface PrintOrderRequest extends Request {
    body: {
        id: string;
    };
}

export const printCafeOrder = async (
    req: PrintOrderRequest,
    res: Response,
    next: NextFunction,
) => {
    try {
        const { id } = req.body;

        // Fetch order from database
        const order = await productOrderService.findProductOrderById(id);

        if (!order) {
            throw new AppError('NOT_FOUND', 'Pesanan tidak ditemukan');
        }

        const result = await printOrderToPrinter(order);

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