import { prisma } from '../../utils/prisma';

export const findAllProducts = async () => {
    return prisma.product.findMany({
        include: { category: true },
        orderBy: { name: 'asc' },
    });
};

export const findProductsByCategory = async (categoryId: string) => {
    return prisma.product.findMany({
        where: { categoryId },
        include: { category: true },
        orderBy: { name: 'asc' },
    });
};

export const findAvailableProducts = async () => {
    return prisma.product.findMany({
        where: { isAvailable: true },
        include: { category: true },
        orderBy: { name: 'asc' },
    });
};

export const findProductById = async (id: string) => {
    return prisma.product.findUnique({
        where: { id },
        include: { category: true },
    });
};

export const createProduct = async (data: any) => {
    return prisma.product.create({
        data: {
            name: data.name,
            description: data.description,
            price: data.price,
            imageUrl: data.imageUrl,
            isAvailable: data.isAvailable ?? true,
            categoryId: data.categoryId,
            kitchenId: data.kitchenId,
        },
    });
};

export const updateProduct = async (id: string, data: any) => {
    return prisma.product.update({
        where: { id },
        data: {
            name: data.name,
            description: data.description,
            price: data.price,
            imageUrl: data.imageUrl,
            isAvailable: data.isAvailable,
            categoryId: data.categoryId,
            kitchenId: data.kitchenId,
        },
    });
};

export const deleteProduct = async (id: string) => {
    return prisma.product.delete({ where: { id } });
};

export const toggleProductAvailability = async (id: string) => {
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return null;

    return prisma.product.update({
        where: { id },
        data: { isAvailable: !product.isAvailable },
    });
};
