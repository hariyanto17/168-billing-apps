import { prisma } from '../../utils/prisma';

const CAFE_API_URL = process.env.CAFE_API_URL || 'http://192.168.1.13:3002';

const findCafeProduct = async (productId: string) => {
    const response = await fetch(`${CAFE_API_URL}/api/products/${productId}`);

    if (!response.ok) {
        throw new Error(`Produk tidak ditemukan di cafe: ${productId}`);
    }

    const result = await response.json() as { status?: string; data?: { id?: string; isAvailable?: boolean } };

    if (result.status === 'error' || !result.data?.id) {
        throw new Error(`Produk tidak ditemukan di cafe: ${productId}`);
    }

    if (result.data.isAvailable === false) {
        throw new Error(`Produk tidak tersedia di cafe: ${productId}`);
    }

    return result.data;
};

export const createProductOrder = async (data: any) => {
    const table = await prisma.tables.findUnique({ where: { id: data.tableId } });
    if (!table) {
        throw new Error("Meja tidak ditemukan");
    }

    if (!Array.isArray(data.items) || data.items.length === 0) {
        throw new Error('Item pesanan tidak boleh kosong');
    }

    await Promise.all(data.items.map((item: any) => findCafeProduct(String(item.productId))));

    const cafeData = {
        tableName: table.name,
        customerName: data.customerName,
        note: data.note,
        paymentType: data.paymentType || 'tunai',
        items: data.items,
    };

    const response = await fetch(`${CAFE_API_URL}/api/product-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cafeData),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || 'Gagal membuat pesanan di cafe');
    }

    return response.json();
};
