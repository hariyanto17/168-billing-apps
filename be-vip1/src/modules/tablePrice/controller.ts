import { NextFunction, Request, Response } from "express";
import { createTablePrice, deleteTablePrice, getTablePricesByTableId, updateTablePrice } from "./service";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";

export const createTablePriceController = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await createTablePrice(req.body);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.created(res, result, "Table price berhasil dibuat");
};

export const getTablePricesByTableIdController = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const { tableId } = req.params;
    const result = await getTablePricesByTableId(tableId as string);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil table prices berdasarkan table ID",
    );
};

export const deleteTablePriceController =
    async (
        req: Request,
        res: Response,
        next: NextFunction,
    ) => {
        const { id } = req.params;
        await deleteTablePrice(id as string);
        return responseHandler.ok(res, null, "Table price berhasil dihapus");
    };

export const updateTablePriceController = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await updateTablePrice(id as string, req.body);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Table price berhasil diupdate");
};
