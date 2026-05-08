import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import * as kitchenService from "./services";

export const getAllKitchens = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await kitchenService.findAllKitchens();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Berhasil mengambil semua kitchen");
};

export const getKitchen = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await kitchenService.findKitchenById(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Berhasil mengambil kitchen");
};

export const createKitchen = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await kitchenService.createKitchen(req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.created(res, result, "Kitchen berhasil dibuat");
};

export const updateKitchen = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await kitchenService.updateKitchen(id, req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Kitchen berhasil diubah");
};

export const deleteKitchen = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await kitchenService.deleteKitchen(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Kitchen berhasil dihapus");
};