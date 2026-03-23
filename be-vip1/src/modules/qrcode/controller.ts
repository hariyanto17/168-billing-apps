import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import { ERROR_CODE } from "../../utils/interface";
import * as qrcodeService from "./services";

export const generateAllQrCodes = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = await qrcodeService.generateAllQrCodes();
    if (result instanceof AppError) {
        next(result);
        return;
    }
    return responseHandler.ok(
        res,
        result,
        "Berhasil generate semua QR code",
    );
};

export const generateQrCode = async (
    req: Request & { params: { tableId: string } },
    res: Response,
    next: NextFunction,
) => {
    const { tableId } = req.params;
    const result = await qrcodeService.generateQrCodeByTableId(tableId);

    if (!result) {
        return responseHandler.notFound(next, "Meja tidak ditemukan");
    }

    if (result instanceof AppError) {
        next(result);
        return;
    }

    return responseHandler.ok(
        res,
        result,
        "Berhasil generate QR code",
    );
};