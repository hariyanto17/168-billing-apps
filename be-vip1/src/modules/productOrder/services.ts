import { prisma } from '../../utils/prisma';

export const createProductOrder = async (data: any) => {
    const table = await prisma.tables.findUnique({ where: { id: data.tableId } });
    if (!table) {
        throw new Error("Meja tidak ditemukan");
    }

    const cafeData = {
        tableName: table.name,
        customerName: data.customerName,
        note: data.note,
        paymentType: data.paymentType || 'tunai',
        items: data.items,
    };

    const response = await fetch('http://192.168.1.13:3002/api/product-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cafeData),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Gagal membuat pesanan di cafe');
    }

    return response.json();
};