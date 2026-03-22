import { prisma } from "../../utils/prisma";
import { logger } from "../../utils/logger";
import { AppError } from "../../utils/errorHandler";
import { ERROR_CODE } from "../../utils/interface";

export const createSuggestion = async (data: any) => {
    try {
        const suggestion = await prisma.suggestion.create({
            data: {
                name: data.name || 'Anonymous',
                suggestion: data.suggestion,
                rating: data.rating || null,
                createIn: data.createIn || 'umum',
                status: 'I',
            },
        });
        return suggestion;
    } catch (error) {
        logger.error("Error creating suggestion:", error);
        throw error;
    }
};

export const getAllSuggestions = async () => {
    try {
        const suggestions = await prisma.suggestion.findMany({
            orderBy: { createdAt: 'desc' },
        });
        return suggestions;
    } catch (error) {
        logger.error("Error fetching suggestions:", error);
        throw error;
    }
};

export const getSuggestionById = async (id: string) => {
    try {
        const suggestion = await prisma.suggestion.findUnique({
            where: { id },
        });

        if (!suggestion) {
            throw new AppError(ERROR_CODE.NOT_FOUND.code, "Saran tidak ditemukan");
        }

        return suggestion;
    } catch (error) {
        logger.error("Error fetching suggestion:", error);
        throw error;
    }
};

export const updateSuggestion = async (id: string, data: any) => {
    try {
        const suggestion = await prisma.suggestion.update({
            where: { id },
            data: {
                status: data.status,
                reviewBy: data.reviewBy,
                reviewAt: data.reviewAt ? new Date(data.reviewAt) : new Date(),
            },
        });
        return suggestion;
    } catch (error) {
        logger.error("Error updating suggestion:", error);
        throw error;
    }
};

export const deleteSuggestion = async (id: string) => {
    try {
        await prisma.suggestion.delete({
            where: { id },
        });
    } catch (error) {
        logger.error("Error deleting suggestion:", error);
        throw error;
    }
};
