import { prisma } from "../../utils/prisma";
import { logger } from "../../utils/logger";

export const getAllPromos = async () => {
  try {
    const promos = await prisma.promo.findMany({
      orderBy: { createdAt: "desc" },
    });
    return promos;
  } catch (error) {
    logger.error("Error fetching promos:", error);
    throw error;
  }
};

export const getPromoById = async (id: string) => {
  try {
    const promo = await prisma.promo.findUnique({
      where: { id },
    });
    return promo;
  } catch (error) {
    logger.error("Error fetching promo:", error);
    throw error;
  }
};

export const createPromo = async (data: any) => {
  try {
    const promo = await prisma.promo.create({
      data: {
        name: data.name,
        totalHour: parseInt(data.totalHour),
        price: parseInt(data.price),
        promoCode: data.promoCode || null,
      },
    });
    return promo;
  } catch (error) {
    logger.error("Error creating promo:", error);
    throw error;
  }
};

export const updatePromo = async (id: string, data: any) => {
  try {
    const promo = await prisma.promo.update({
      where: { id },
      data: {
        name: data.name,
        totalHour: parseInt(data.totalHour),
        price: parseInt(data.price),
        promoCode: data.promoCode || null,
      },
    });
    return promo;
  } catch (error) {
    logger.error("Error updating promo:", error);
    throw error;
  }
};

/**
 * Upsert promo - create if not exists, update if exists
 * Used for syncing from Firestore
 */
export const upsertPromo = async (id: string, data: any) => {
  try {
    const promo = await prisma.promo.upsert({
      where: { id },
      create: {
        id,
        name: data.name,
        totalHour: parseInt(data.totalHour),
        price: parseInt(data.price),
        promoCode: data.promoCode || null,
      },
      update: {
        name: data.name,
        totalHour: parseInt(data.totalHour),
        price: parseInt(data.price),
        promoCode: data.promoCode || null,
      },
    });
    return promo;
  } catch (error) {
    logger.error("Error upserting promo:", error);
    throw error;
  }
};

export const deletePromo = async (id: string) => {
  try {
    const promo = await prisma.promo.delete({
      where: { id },
    });
    return promo;
  } catch (error) {
    logger.error("Error deleting promo:", error);
    throw error;
  }
};
