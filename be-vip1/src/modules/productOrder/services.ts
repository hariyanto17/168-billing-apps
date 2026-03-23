import { prisma } from '../../utils/prisma';
import { AppError } from '../../utils/errorHandler';

export const findAllProductOrders = async () => {
    return prisma.productOrder.findMany({
        include: {
            table: true,
            orderItems: {
                include: { product: true },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const findProductOrderById = async (id: string) => {
    return prisma.productOrder.findUnique({
        where: { id },
        include: {
            table: true,
            orderItems: {
                include: { product: true },
            },
        },
    });
};

export const findProductOrdersByTable = async (tableId: string) => {
    return prisma.productOrder.findMany({
        where: { tableId },
        include: {
            table: true,
            orderItems: {
                include: { product: true },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const findProductOrdersByStatus = async (status: string) => {
    return prisma.productOrder.findMany({
        where: { status: status as any },
        include: {
            table: true,
            orderItems: {
                include: { product: true },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
};

export const createProductOrder = async (data: any) => {
    // Calculate total amount from items
    const totalAmount = data.items.reduce((sum: number, item: any) => {
        return sum + (item.price * item.quantity);
    }, 0);

    // Create order with items in a transaction
    return prisma.$transaction(async (tx) => {
        const order = await tx.productOrder.create({
            data: {
                tableId: data.tableId,
                totalAmount,
                note: data.note,
                status: 'pending',
                paymentType: data.paymentType || 'tunai',
            },
        });

        // Create order items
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

        // Return order with items
        return tx.productOrder.findUnique({
            where: { id: order.id },
            include: {
                table: true,
                orderItems: {
                    include: { product: true },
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
            table: true,
            orderItems: {
                include: { product: true },
            },
        },
    });
};

export const updateProductOrderPaymentType = async (id: string, paymentType: string) => {
    return prisma.productOrder.update({
        where: { id },
        data: { paymentType: paymentType as any },
        include: {
            table: true,
            orderItems: {
                include: { product: true },
            },
        },
    });
};

export const deleteProductOrder = async (id: string) => {
    return prisma.productOrder.delete({ where: { id } });
};

// Helper to get start of today in local timezone (WITA)
const getStartOfToday = (): Date => {
    const now = new Date();
    // Add 8 hours for WITA timezone offset
    now.setHours(now.getHours() + 8);
    now.setHours(0, 0, 0, 0);
    // Subtract 8 hours to get back to UTC
    now.setHours(now.getHours() - 8);
    return now;
};

export const findTodayPendingOrders = async () => {
    const startOfToday = getStartOfToday();

    return prisma.productOrder.findMany({
        where: {
            createdAt: {
                gte: startOfToday,
            },
            status: 'pending',
        },
        include: {
            table: true,
            orderItems: {
                include: {
                    product: true,
                },
            },
        },
        orderBy: {
            createdAt: 'desc',
        },
    });
};

export const findTodayConfirmedOrders = async () => {
    const startOfToday = getStartOfToday();

    return prisma.productOrder.findMany({
        where: {
            createdAt: {
                gte: startOfToday,
            },
            status: 'confirmed',
        },
        include: {
            table: true,
            orderItems: {
                include: {
                    product: true,
                },
            },
        },
        orderBy: {
            createdAt: 'desc',
        },
    });
};

export const findTodayOrdersByStatus = async (status: string) => {
    const startOfToday = getStartOfToday();
    const validStatuses = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
        throw new Error(`Invalid status: ${status}. Valid statuses are: ${validStatuses.join(', ')}`);
    }

    return prisma.productOrder.findMany({
        where: {
            createdAt: {
                gte: startOfToday,
            },
            status: status as any,
        },
        include: {
            table: true,
            orderItems: {
                include: {
                    product: true,
                },
            },
        },
        orderBy: {
            createdAt: 'desc',
        },
    });
};
