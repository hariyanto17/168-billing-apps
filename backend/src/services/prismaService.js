import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const initializePrisma = async () => {
  try {
    await prisma.$connect();
    console.log("=> Prisma PostgreSQL terkoneksi.");
    return true;
  } catch (error) {
    console.error("!!! Gagal inisialisasi Prisma:", error.message);
    return false;
  }
};

export const getPrisma = () => prisma;

export const saveTransactionToDB = async (transactionData) => {
  try {
    const {
      relay,
      startTime,
      endTime,
      totalAmount,
      pricingType,
      promoName,
      customerName,
      tableNumber,
      paymentType,
      transactionType,
      createdBy,
      firebaseDocId,
    } = transactionData;

    const transaction = await prisma.transaction.create({
      data: {
        relay,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        durationSeconds: Math.round((endTime - startTime) / 1000),
        totalAmount: Math.round(totalAmount),
        pricingType: pricingType || null,
        promoName: promoName || null,
        customerName: customerName || null,
        tableNumber: tableNumber || null,
        paymentType: paymentType || null,
        transactionType: transactionType || null,
        createdBy: createdBy || null,
        firebaseDocId: firebaseDocId || null,
        isSynced: false, // Akan diset true setelah sync ke Firestore
      },
    });

    console.log(
      `   [Prisma] Transaksi relay ${relay} tersimpan ke PostgreSQL (ID: ${transaction.id})`
    );
    return transaction;
  } catch (error) {
    console.error(
      "   [Prisma] Gagal menyimpan transaksi ke PostgreSQL:",
      error.message
    );
    throw error;
  }
};

export const getUnsyncedTransactions = async () => {
  try {
    const unsyncedTransactions = await prisma.transaction.findMany({
      where: {
        isSynced: false,
      },
      orderBy: {
        createdAt: "asc",
      },
    });
    return unsyncedTransactions;
  } catch (error) {
    console.error(
      "   [Prisma] Gagal mengambil transaksi unsynced:",
      error.message
    );
    return [];
  }
};

export const markTransactionAsSynced = async (
  transactionId,
  firebaseDocId
) => {
  try {
    const transaction = await prisma.transaction.update({
      where: { id: transactionId },
      data: {
        isSynced: true,
        syncedAt: new Date(),
        firebaseDocId: firebaseDocId,
      },
    });
    console.log(
      `   [Prisma] Transaksi ${transactionId} ditandai sebagai synced`
    );
    return transaction;
  } catch (error) {
    console.error(
      "   [Prisma] Gagal update status sync:",
      error.message
    );
    throw error;
  }
};

export const getTransactionHistory = async (
  limit = 50,
  offset = 0,
  onlyUnsynced = false
) => {
  try {
    const where = onlyUnsynced ? { isSynced: false } : {};
    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });
    return transactions;
  } catch (error) {
    console.error(
      "   [Prisma] Gagal mengambil history:",
      error.message
    );
    return [];
  }
};

export const getTransactionStats = async (startDate, endDate) => {
  try {
    const stats = await prisma.transaction.aggregate({
      where: {
        createdAt: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      },
      _sum: {
        totalAmount: true,
      },
      _count: {
        id: true,
      },
    });
    return {
      totalTransactions: stats._count.id,
      totalRevenue: stats._sum.totalAmount || 0,
    };
  } catch (error) {
    console.error(
      "   [Prisma] Gagal mengambil stats:",
      error.message
    );
    return { totalTransactions: 0, totalRevenue: 0 };
  }
};

// Cleanup on exit
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
