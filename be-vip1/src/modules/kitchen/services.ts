import { prisma } from '../../utils/prisma';
import { AppError } from '../../utils/errorHandler';

export const findAllKitchens = async () => {
    return prisma.kitchen.findMany({
        orderBy: { name: 'asc' },
    });
};

export const findKitchenById = async (id: string) => {
    return prisma.kitchen.findUnique({
        where: { id },
        include: {
            products: { include: { category: true } },
        },
    });
};

export const createKitchen = async (data: any) => {
    return prisma.kitchen.create({
        data: {
            name: data.name,
            isActive: data.isActive ?? true,
        },
    });
};

export const updateKitchen = async (id: string, data: any) => {
    return prisma.kitchen.update({
        where: { id },
        data: {
            name: data.name,
            isActive: data.isActive,
        },
    });
};

export const deleteKitchen = async (id: string) => {
    return prisma.kitchen.delete({ where: { id } });
};

export const toggleKitchenActive = async (id: string) => {
    const kitchen = await prisma.kitchen.findUnique({ where: { id } });
    if (!kitchen) return null;

    return prisma.kitchen.update({
        where: { id },
        data: { isActive: !kitchen.isActive },
    });
};