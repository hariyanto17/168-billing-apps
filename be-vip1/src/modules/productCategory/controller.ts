import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import * as productCategoryService from "./services";

export const getAllProductCategories = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productCategoryService.findAllProductCategories();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil semua kategori produk",
    );
};

export const getProductCategory = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;

    const result = await productCategoryService.findProductCategoryById(id);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Berhasil mengambil kategori produk");
};

export const createProductCategory = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productCategoryService.createProductCategory(req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.created(res, result, "Kategori produk berhasil dibuat");
};

export const updateProductCategory = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await productCategoryService.updateProductCategory(id, req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Kategori produk berhasil diupdate");
};

export const deleteProductCategory = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await productCategoryService.deleteProductCategory(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Kategori produk berhasil dihapus");
};
