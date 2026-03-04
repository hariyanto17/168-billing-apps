import { NextFunction, Response } from "express";

import { ERROR_CODE } from "../../../shared/types/index";
import { AppError } from "./errorHandler";

export const responseHandler = {
    ok<T, M = null>(res: Response, data: T, message = "success", meta?: M) {
        return res.status(200).json({
            status: "success",
            message,
            data,
            meta,
        });
    },
    created<T>(res: Response, data: T, message = "created") {
        return res.status(201).json({
            status: "success",
            message,
            data,
        });
    },

    error: (res: Response, error: unknown) => {
        if (error instanceof AppError) {
            return res.status(error.httpStatus).json({
                status: "error",
                code: error.code,
                message: error.message,
            });
        }

        return res.status(500).json({
            status: "error",
            code: "INTERNAL_SERVER_ERROR",
            message: (error as Error)?.message || "Internal Server Error",
        });
    },

    badRequest(next: NextFunction, message = ERROR_CODE.BAD_REQUEST.message) {
        next(new AppError(ERROR_CODE.BAD_REQUEST.code, message));
    },
    unauthorized(next: NextFunction, message = ERROR_CODE.UNAUTHORIZED.message) {
        next(new AppError(ERROR_CODE.UNAUTHORIZED.code, message));
    },
    forbidden(next: NextFunction, message = ERROR_CODE.FORBIDDEN.message) {
        next(new AppError(ERROR_CODE.FORBIDDEN.code, message));
    },
    notFound(next: NextFunction, message = ERROR_CODE.NOT_FOUND.message) {
        next(new AppError(ERROR_CODE.NOT_FOUND.code, message));
    },
    methodNotAllowed(
        next: NextFunction,
        message = ERROR_CODE.METHOD_NOT_ALLOWED.message
    ) {
        next(new AppError(ERROR_CODE.METHOD_NOT_ALLOWED.code, message));
    },
    conflict(next: NextFunction, message = ERROR_CODE.CONFLICT.message) {
        next(new AppError(ERROR_CODE.CONFLICT.code, message));
    },
    internalServerError(
        next: NextFunction,
        message = ERROR_CODE.INTERNAL_SERVER_ERROR.message
    ) {
        next(new AppError(ERROR_CODE.INTERNAL_SERVER_ERROR.code, message));
    },
    tooManyRequests(
        next: NextFunction,
        message = ERROR_CODE.TOO_MANY_REQUESTS.message
    ) {
        next(new AppError(ERROR_CODE.TOO_MANY_REQUESTS.code, message));
    },
};
