import { prisma } from "../../utils/prisma";
import { logger } from "../../utils/logger";
import { AppError } from "../../utils/errorHandler";
import { ERROR_CODE } from "../../utils/interface";

export const createTablePrice = async (data: any) => {
    try {
        const tablePrice = await prisma.tablePricingTier.create({
            data: {
                tableId: data.tableId,
                pricingTierId: data.pricingTierId
            }
        });
        return tablePrice;
    } catch (error) {
        logger.error("Error creating table price:", error);
        throw error;
    }
};

export const getTablePricesByTableId = async (tableId: string) => {
    try {
        const tablePrices = await prisma.tablePricingTier.findMany({
            where: { tableId },
            include: {
                pricingTier: true
            }
        });
        return tablePrices;
    } catch (error) {
        logger.error("Error fetching table prices:", error);
        throw error;
    }
};

export const deleteTablePrice = async (id: string) => {
    try {
        await prisma.tablePricingTier.delete({
            where: { id },
        });
    } catch (error) {
        logger.error("Error deleting table price:", error);
        throw error;
    }
};

export const updateTablePrice = async (id: string, data: any) => {
    try {
        const tablePrice = await prisma.tablePricingTier.update({
            where: { id },
            data: {
                pricingTierId: data.pricingTierId
            }
        });
        return tablePrice;
    } catch (error) {
        logger.error("Error updating table price:", error);
        throw error;
    }
};