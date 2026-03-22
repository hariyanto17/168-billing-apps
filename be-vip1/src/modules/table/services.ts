import { prisma } from "../../utils/prisma";
import { logger } from "../../utils/logger";
import { getAllTablesDTO } from "./tableDTO";

export const getAllTables = async () => {
  try {
    const tables = await prisma.tables.findMany({
      orderBy: { switch: "asc" },
      include: {
        tablePricingTiers: {
          include: { pricingTier: true }
        }
      },
    });
    return getAllTablesDTO(tables)
  } catch (error) {
    logger.error("Error fetching tables:", error);
    throw error;
  }
};

export const getTableById = async (id: string) => {
  try {
    const table = await prisma.tables.findUnique({
      where: { id },
      include: {
        tablePricingTiers: {
          include: { pricingTier: true }
        }
      },
    });
    return table;
  } catch (error) {
    logger.error("Error fetching table:", error);
    throw error;
  }
};

export const createTable = async (data: any) => {
  try {
    const table = await prisma.tables.create({
      data: {
        name: data.name,
        switch: data.switch,
        type: data.type.toLowerCase(),
        tablePricingTiers: data.tableIds
          ? { create: data.tableIds.map((pricingTierId: string) => ({ pricingTierId })) }
          : undefined,
      },
      include: { tablePricingTiers: true },
    });
    return table;
  } catch (error) {
    logger.error("Error creating table:", error);
    throw error;
  }
};

export const updateTable = async (id: string, data: any) => {
  try {
    const table = await prisma.tables.update({
      where: { id },
      data: {
        name: data.name,
        switch: data.switch,
        type: data.type?.toLowerCase(),
        tablePricingTiers: data.tableIds
          ? {
            deleteMany: {},
            create: data.tableIds.map((pricingTierId: string) => ({ pricingTierId })),
          }
          : undefined,
      },
      include: { tablePricingTiers: true },
    });
    return table;
  } catch (error) {
    logger.error("Error updating table:", error);
    throw error;
  }
};

/**
 * Upsert table - create if not exists, update if exists
 * Used for syncing from Firestore
 */
export const upsertTable = async (id: string, data: any) => {
  try {
    const table = await prisma.tables.upsert({
      where: { id },
      create: {
        id,
        name: data.name,
        switch: data.switch,
        type: data.type?.toLowerCase() || "ps",
        tablePricingTiers: data.tableIds
          ? { create: data.tableIds.map((pricingTierId: string) => ({ pricingTierId })) }
          : undefined,
      },
      update: {
        name: data.name,
        switch: data.switch,
        type: data.type?.toLowerCase(),
        tablePricingTiers: data.tableIds
          ? {
            deleteMany: {},
            create: data.tableIds.map((pricingTierId: string) => ({ pricingTierId })),
          }
          : undefined,
      },
      include: { tablePricingTiers: true },
    });
    return table;
  } catch (error) {
    logger.error("Error upserting table:", error);
    throw error;
  }
};

export const deleteTable = async (id: string) => {
  try {
    const table = await prisma.tables.delete({
      where: { id },
    });
    return table;
  } catch (error) {
    logger.error("Error deleting table:", error);
    throw error;
  }
};

/**
 * Get table by switch number and location type
 * Used for Firestore migration to resolve tableId
 */
export const getTableBySwitchAndType = async (switchNum: number, type: string) => {
  try {
    const table = await prisma.tables.findFirst({
      where: {
        switch: switchNum,
        type: type.toLowerCase() as any,
      },
    });
    return table;
  } catch (error) {
    logger.error("Error fetching table by switch and type:", error);
    throw error;
  }
};
