import { NextFunction, Response } from "express";
import { responseHandler } from "../../utils/responeHandler";
import { AppError } from "../../utils/errorHandler";
import { AuthRequest } from "../../middleware/authMiddleware";
import {
    createSuggestion,
    getAllSuggestions,
    getSuggestionById,
    updateSuggestion,
    deleteSuggestion,
} from "./services";

export const createSuggestionController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await createSuggestion(req.body);
        return responseHandler.created(res, result, "Saran berhasil ditambahkan");
    } catch (error) {
        next(error);
    }
};

export const getAllSuggestionsController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await getAllSuggestions();
        return responseHandler.ok(res, result, "Data saran berhasil diambil");
    } catch (error) {
        next(error);
    }
};

export const getSuggestionByIdController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await getSuggestionById(req.params.id as string);
        return responseHandler.ok(res, result, "Data saran berhasil diambil");
    } catch (error) {
        next(error);
    }
};

export const updateSuggestionController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await updateSuggestion(req.params.id as string, {
            ...req.body,
            reviewBy: req.user?.email || 'admin',
        });
        return responseHandler.ok(res, result, "Saran berhasil diperbarui");
    } catch (error) {
        next(error);
    }
};

export const deleteSuggestionController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        await deleteSuggestion(req.params.id as string);
        return responseHandler.ok(res, null, "Saran berhasil dihapus");
    } catch (error) {
        next(error);
    }
};
