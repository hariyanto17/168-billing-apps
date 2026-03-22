import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import * as productService from "./services";

export const getAllProducts = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productService.findAllProducts();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil semua produk",
    );
};

export const getAvailableProducts = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productService.findAvailableProducts();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil produk yang tersedia",
    );
};

export const getProductsByCategory = async (
    req: Request & { params: { categoryId: string } },
    res: Response,
    next: NextFunction,
) => {
    const { categoryId } = req.params;
    const result = await productService.findProductsByCategory(categoryId);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil produk berdasarkan kategori",
    );
};

export const getProduct = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;

    const result = await productService.findProductById(id);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Berhasil mengambil produk");
};

export const createProduct = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productService.createProduct(req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.created(res, result, "Produk berhasil dibuat");
};

export const updateProduct = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await productService.updateProduct(id, req.body);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Produk berhasil diupdate");
};

export const deleteProduct = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await productService.deleteProduct(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Produk berhasil dihapus");
};

export const toggleProductAvailability = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await productService.toggleProductAvailability(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Ketersediaan produk berhasil diubah");
};
