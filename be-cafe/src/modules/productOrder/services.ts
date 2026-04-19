import { prisma } from '../../utils/prisma';
import { AppError } from '../../utils/errorHandler';

export const findAllProductOrders = async () => {
    return prisma.productOrder.findMany({
        include: {
            orderItems: {
                include: { product: { include: { category: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const findProductOrderById = async (id: string) => {
    return prisma.productOrder.findUnique({
        where: { id },
        include: {
            orderItems: {
                include: { product: { include: { category: true } } },
            },
        },
    });
};

export const findProductOrdersByTable = async (tableName: string) => {
    return prisma.productOrder.findMany({
        where: { tableName },
        include: {
            orderItems: {
                include: { product: { include: { category: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const findProductOrdersByStatus = async (status: string) => {
    return prisma.productOrder.findMany({
        where: { status: status as any },
        include: {
            orderItems: {
                include: { product: { include: { category: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const createProductOrder = async (data: any) => {
    const totalAmount = data.items.reduce((sum: number, item: any) => {
        return sum + (item.price * item.quantity);
    }, 0);

    return prisma.$transaction(async (tx) => {
        const order = await tx.productOrder.create({
            data: {
                tableName: data.tableName || data.tableId,
                customerName: data.customerName,
                totalAmount,
                note: data.note,
                status: 'pending',
                paymentType: data.paymentType || 'tunai',
            },
        });

        for (const item of data.items) {
            await tx.productOrderItem.create({
                data: {
                    orderId: order.id,
                    productId: item.productId,
                    quantity: item.quantity,
                    price: item.price,
                },
            });
        }

        return tx.productOrder.findUnique({
            where: { id: order.id },
            include: {
                orderItems: {
                    include: { product: { include: { category: true } } },
                },
            },
        });
    });
};

export const updateProductOrderStatus = async (id: string, status: string) => {
    return prisma.productOrder.update({
        where: { id },
        data: { status: status as any },
        include: {
            orderItems: {
                include: { product: { include: { category: true } } },
            },
        },
    });
};

export const updateProductOrderPaymentType = async (id: string, paymentType: string) => {
    return prisma.productOrder.update({
        where: { id },
        data: { paymentType: paymentType as any },
        include: {
            orderItems: {
                include: { product: { include: { category: true } } },
            },
        },
    });
};

export const deleteProductOrder = async (id: string) => {
    return prisma.productOrder.delete({ where: { id } });
};

const getStartOfToday = (): Date => {
    const now = new Date();
    now.setHours(now.getHours() + 8);
    now.setHours(0, 0, 0, 0);
    now.setHours(now.getHours() - 8);
    return now;
};

export const findTodayPendingOrders = async () => {
    const startOfToday = getStartOfToday();

    return prisma.productOrder.findMany({
        where: {
            createdAt: { gte: startOfToday },
            status: 'pending',
        },
        include: {
            orderItems: { include: { product: true } },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const findTodayOrdersByStatus = async (status: string) => {
    const startOfToday = getStartOfToday();
    const validStatuses = ['pending', 'preparing', 'ready', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
        throw new Error(`Invalid status: ${status}. Valid statuses are: ${validStatuses.join(', ')}`);
    }

    return prisma.productOrder.findMany({
        where: {
            createdAt: { gte: startOfToday },
            status: status as any,
        },
        include: {
            orderItems: { include: { product: true } },
        },
        orderBy: { createdAt: 'desc' },
    });
};