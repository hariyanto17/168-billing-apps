import { prisma } from "../../utils/prisma";
import { logger } from "../../utils/logger";

export const getAllTables = async () => {
  try {
    const tables = await prisma.tables.findMany({
      orderBy: { switch: "asc" },
    });
    return tables;
  } catch (error) {
    logger.error("Error fetching tables:", error);
    throw error;
  }
};

export const getTableById = async (id: string) => {
  try {
    const table = await prisma.tables.findUnique({
      where: { id },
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
        pricingTiers: data.pricingTiers || [],
      },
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
        pricingTiers: data.pricingTiers,
      },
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
        pricingTiers: data.pricingTiers || [],
      },
      update: {
        name: data.name,
        switch: data.switch,
        type: data.type?.toLowerCase(),
        pricingTiers: data.pricingTiers,
      },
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
