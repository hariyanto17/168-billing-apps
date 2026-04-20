import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import * as productOrderService from "./services";

export const getAllProductOrders = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productOrderService.findAllProductOrders();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil semua pesanan produk",
    );
};

export const getProductOrder = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;

    const result = await productOrderService.findProductOrderById(id);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Berhasil mengambil pesanan produk");
};

export const getProductOrdersByTable = async (
    req: Request & { params: { tableId: string } },
    res: Response,
    next: NextFunction,
) => {
    const { tableId } = req.params;

    const result = await productOrderService.findProductOrdersByTable(tableId);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil pesanan produk berdasarkan meja",
    );
};

export const getProductOrdersByStatus = async (
    req: Request & { params: { status: string } },
    res: Response,
    next: NextFunction,
) => {
    const { status } = req.params;

    const result = await productOrderService.findProductOrdersByStatus(status);

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil pesanan produk berdasarkan status",
    );
};

export const getProductOrdersFiltered = async (
    req: Request & { query: { status?: string } },
    res: Response,
    next: NextFunction,
) => {
    const { status } = req.query;

    let result;
    if (status) {
        result = await productOrderService.findProductOrdersByStatus(status);
    } else {
        result = await productOrderService.findAllProductOrders();
    }

    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        status ? `Berhasil mengambil pesanan produk berdasarkan status ${status}` : "Berhasil mengambil semua pesanan produk",
    );
};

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

export const updateProductOrderStatus = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const { status } = req.body;
    const result = await productOrderService.updateProductOrderStatus(id, status);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Status pesanan produk berhasil diubah",
    );
};

export const updateKitchenGroupStatus = async (
    req: Request & { params: { id: string; kitchenId: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id, kitchenId } = req.params;
    const { status } = req.body;
    const result = await productOrderService.updateKitchenGroupStatus(id, kitchenId, status);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Status kitchen group berhasil diubah",
    );
};

export const updateProductOrderPaymentType = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const { paymentType } = req.body;
    const result = await productOrderService.updateProductOrderPaymentType(id, paymentType);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Jenis pembayaran pesanan produk berhasil diubah",
    );
};

export const updateProductOrderSyncStatus = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const { syncStatus } = req.body;
    const result = await productOrderService.updateProductOrderSyncStatus(id, syncStatus);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Sync status pesanan produk berhasil diubah",
    );
};

export const deleteProductOrder = async (
    req: Request & { params: { id: string } },
    res: Response,
    next: NextFunction,
) => {
    const { id } = req.params;
    const result = await productOrderService.deleteProductOrder(id);
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(res, result, "Pesanan produk berhasil dihapus");
};

export const getTodayPendingOrders = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await productOrderService.findTodayPendingOrders();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil pesanan pending hari ini",
    );
};

 export const getTodayOrdersByStatus = async (
     req: Request,
     res: Response,
     next: NextFunction,
 ) => {
     const status = req.params.status as string;
     
     if (!status) {
         next(new AppError("BAD_REQUEST", "Status parameter is required"));
         return;
     }
     
     try {
         const result = await productOrderService.findTodayOrdersByStatus(status);
         return responseHandler.ok(
             res,
             result,
             `Berhasil mengambil pesanan ${status} hari ini`,
         );
     } catch (error: any) {
         next(new AppError("BAD_REQUEST", error.message));
     }
 };

export const getProductOrdersBySyncStatus = async (
    req: Request & { query: { syncStatus: string } },
    res: Response,
    next: NextFunction,
) => {
    const syncStatus = req.query.syncStatus === 'true';
    
    const result = await productOrderService.findProductOrdersBySyncStatus(syncStatus);
    
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil mengambil pesanan produk berdasarkan sync status",
    );
};
