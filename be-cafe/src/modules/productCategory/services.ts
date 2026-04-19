import { prisma } from '../../utils/prisma';

export const findAllProductCategories = async () => {
    return prisma.productCategory.findMany({
        include: { products: true },
        orderBy: { name: 'asc' },
    });
};

export const findProductCategoryById = async (id: string) => {
    return prisma.productCategory.findUnique({
        where: { id },
        include: { products: true },
    });
};

export const createProductCategory = async (data: any) => {
    return prisma.productCategory.create({
        data: {
            name: data.name,
            description: data.description,
        },
    });
};

export const updateProductCategory = async (id: string, data: any) => {
    return prisma.productCategory.update({
        where: { id },
        data: {
            name: data.name,
            description: data.description,
        },
    });
};

export const deleteProductCategory = async (id: string) => {
    return prisma.productCategory.delete({ where: { id } });
};
