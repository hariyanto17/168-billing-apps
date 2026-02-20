import { prisma } from '../../utils/prisma';

export const findAllPricingTiers = async () => {
    return prisma.pricingTier.findMany({
        include: { tablePricingTiers: { include: { table: true } } },
    });
};

export const findPricingTierById = async (id: string) => {
    return prisma.pricingTier.findUnique({
        where: { id },
        include: { tablePricingTiers: { include: { table: true } } },
    });
};

export const createPricingTier = async (data: any) => {
    return prisma.pricingTier.create({
        data: {
            name: data.name,
            fromHour: data.fromHour,
            toHour: data.toHour,
            price: data.price,
        },
    });
};

export const updatePricingTier = async (id: string, data: any) => {
    return prisma.pricingTier.update({
        where: { id },
        data: {
            name: data.name,
            fromHour: data.fromHour,
            toHour: data.toHour,
            price: data.price,
        },
        include: { tablePricingTiers: true },
    });
};

export const deletePricingTier = async (id: string) => {
    return prisma.pricingTier.delete({ where: { id } });
};
