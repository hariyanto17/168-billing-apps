import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import * as pricingTierService from "./services";

export const getAllPricingTiers = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await pricingTierService.findAllPricingTiers();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil semua pricing tier",
    );
};

export const getPricingTier = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;

    const result = await pricingTierService.findPricingTierById(id);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Berhasil mengambil pricing tier");
};

export const createPricingTier = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await pricingTierService.createPricingTier(req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.created(res, result, "Pricing tier berhasil dibuat");
};

export const updatePricingTier = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await pricingTierService.updatePricingTier(id, req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Pricing tier berhasil diupdate");
};

export const deletePricingTier = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await pricingTierService.deletePricingTier(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Pricing tier berhasil dihapus");
};
