import { prisma } from '../../utils/prisma';

interface KitchenGroup {
    kitchenId: string;
    kitchenName: string;
    status: string;
    items: any[];
}

const getGroupStatus = (items: any[]): string => {
    const statuses = items.map(i => i.status || 'pending');
    if (statuses.every(s => s === 'ready')) return 'ready';
    if (statuses.some(s => s === 'preparing')) return 'preparing';
    if (statuses.every(s => s === 'completed')) return 'completed';
    if (statuses.some(s => s === 'cancelled')) return 'cancelled';
    return 'pending';
};

const groupByKitchen = (order: any) => {
    const groups: KitchenGroup[] = [];
    const kitchenMap = new Map<string, KitchenGroup>();

    for (const item of order.orderItems) {
        const kitchenId = item.product.kitchenId || 'default';
        const kitchenName = item.product.kitchen?.name || '其他';

        if (!kitchenMap.has(kitchenId)) {
            const group = { kitchenId, kitchenName, status: 'pending', items: [] };
            kitchenMap.set(kitchenId, group);
            groups.push(group);
        }
        kitchenMap.get(kitchenId)!.items.push(item);
    }

    // Calculate status for each group
    for (const group of groups) {
        group.status = getGroupStatus(group.items);
    }

    return { ...order, kitchenGroups: groups };
};

export const findAllProductOrders = async () => {
    const orders = await prisma.productOrder.findMany({
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
    return orders.map(groupByKitchen);
};

export const findProductOrderById = async (id: string) => {
    const order = await prisma.productOrder.findUnique({
        where: { id },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
    });
    return order ? groupByKitchen(order) : null;
};

export const findProductOrdersByTable = async (tableName: string) => {
    const orders = await prisma.productOrder.findMany({
        where: { tableName },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
    return orders.map(groupByKitchen);
};

export const findProductOrdersByStatus = async (status: string) => {
    const orders = await prisma.productOrder.findMany({
        where: { status: status as any },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
    return orders.map(groupByKitchen);
};

export const findProductOrdersBySyncStatus = async (syncStatus: boolean) => {
    const orders = await prisma.productOrder.findMany({
        where: { syncStatus },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
    return orders.map(groupByKitchen);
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
                syncStatus: false,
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
                    include: { product: { include: { category: true, kitchen: true } } },
                },
            },
        });
    });
};

export const updateProductOrderStatus = async (id: string, status: string) => {
    const order = await prisma.productOrder.update({
        where: { id },
        data: { status: status as any },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
    });
    return groupByKitchen(order);
};

export const updateProductOrderPaymentType = async (id: string, paymentType: string) => {
    const order = await prisma.productOrder.update({
        where: { id },
        data: { paymentType: paymentType as any },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
    });
    return groupByKitchen(order);
};

export const updateProductOrderSyncStatus = async (id: string, syncStatus: boolean) => {
    const order = await prisma.productOrder.update({
        where: { id },
        data: { syncStatus },
        include: {
            orderItems: {
                include: { product: { include: { category: true, kitchen: true } } },
            },
        },
    });
    return groupByKitchen(order);
};

export const updateKitchenGroupStatus = async (orderId: string, kitchenId: string, status: string) => {
    const order = await prisma.productOrder.findUnique({
        where: { id: orderId },
        include: {
            orderItems: { include: { product: { include: { kitchen: true } } } },
        },
    });
    
    if (!order) throw new Error("Order tidak ditemukan");
    
    const itemIds = order.orderItems
        .filter(item => item.product.kitchenId === kitchenId)
        .map(item => item.id);
    
    await prisma.productOrderItem.updateMany({
        where: { id: { in: itemIds } },
        data: { status: status as any },
    });
    
    const updatedOrder = await prisma.productOrder.findUnique({
        where: { id: orderId },
        include: { orderItems: true },
    });
    
    if (updatedOrder) {
        const allItemsCompleted = updatedOrder.orderItems.every(
            (item) => item.status === 'completed'
        );
        
        if (allItemsCompleted && order.status !== 'completed') {
            await prisma.productOrder.update({
                where: { id: orderId },
                data: { status: 'completed' },
            });
        }
    }
    
    return findProductOrderById(orderId);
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
    const orders = await prisma.productOrder.findMany({
        where: {
            createdAt: { gte: startOfToday },
            status: 'pending',
        },
        include: {
            orderItems: { include: { product: { include: { kitchen: true } } } },
        },
        orderBy: { createdAt: 'desc' },
    });
    return orders.map(groupByKitchen);
};

export const findTodayOrdersByStatus = async (status: string) => {
    const startOfToday = getStartOfToday();
    const validStatuses = ['pending', 'preparing', 'ready', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
        throw new Error(`Invalid status: ${status}. Valid statuses are: ${validStatuses.join(', ')}`);
    }

    const orders = await prisma.productOrder.findMany({
        where: {
            createdAt: { gte: startOfToday },
            status: status as any,
        },
        include: {
            orderItems: { include: { product: { include: { kitchen: true } } } },
        },
        orderBy: { createdAt: 'desc' },
    });
    return orders.map(groupByKitchen);
};