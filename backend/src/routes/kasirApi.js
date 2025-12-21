import express from "express";
import {
  saveTransactionToDB,
  getUnsyncedTransactions,
  markTransactionAsSynced,
  getTransactionHistory,
  getTransactionStats,
  getPrisma,
} from "../services/prismaService.js";

const router = express.Router();

// ===== KASIR API ENDPOINTS =====

/**
 * POST /api/kasir/transaction
 * Simpan transaksi baru (untuk offline support)
 */
router.post("/transaction", async (req, res) => {
  try {
    const transactionData = req.body;

    // Validasi data minimal
    if (!transactionData.relay || !transactionData.startTime || !transactionData.endTime) {
      return res.status(400).json({
        error: "Missing required fields: relay, startTime, endTime",
      });
    }

    const transaction = await saveTransactionToDB(transactionData);
    res.json({
      success: true,
      transaction,
      message: "Transaksi berhasil disimpan ke database lokal",
    });
  } catch (error) {
    console.error("Error saving transaction:", error.message);
    res.status(500).json({
      error: "Gagal menyimpan transaksi",
      details: error.message,
    });
  }
});

/**
 * GET /api/kasir/transaction/unsynced
 * Ambil semua transaksi yang belum tersync ke Firestore (offline queue)
 */
router.get("/transaction/unsynced", async (req, res) => {
  try {
    const unsynced = await getUnsyncedTransactions();
    res.json({
      success: true,
      count: unsynced.length,
      transactions: unsynced,
    });
  } catch (error) {
    res.status(500).json({
      error: "Gagal mengambil transaksi unsynced",
      details: error.message,
    });
  }
});

/**
 * PUT /api/kasir/transaction/:id/sync
 * Tandai transaksi sebagai sudah tersync
 */
router.put("/transaction/:id/sync", async (req, res) => {
  try {
    const { id } = req.params;
    const { firebaseDocId } = req.body;

    const transaction = await markTransactionAsSynced(id, firebaseDocId);
    res.json({
      success: true,
      message: "Transaksi ditandai sebagai synced",
      transaction,
    });
  } catch (error) {
    res.status(500).json({
      error: "Gagal update status sync",
      details: error.message,
    });
  }
});

/**
 * GET /api/kasir/history
 * Ambil riwayat transaksi dengan pagination
 * Query params: limit=50, offset=0, onlyUnsynced=false
 */
router.get("/history", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const offset = parseInt(req.query.offset) || 0;
    const onlyUnsynced = req.query.onlyUnsynced === "true";

    const transactions = await getTransactionHistory(limit, offset, onlyUnsynced);
    res.json({
      success: true,
      count: transactions.length,
      limit,
      offset,
      transactions,
    });
  } catch (error) {
    res.status(500).json({
      error: "Gagal mengambil history",
      details: error.message,
    });
  }
});

/**
 * GET /api/kasir/stats
 * Ambil statistik transaksi untuk periode tertentu
 * Query params: startDate (ISO), endDate (ISO)
 */
router.get("/stats", async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        error: "Missing query params: startDate, endDate (ISO format)",
      });
    }

    const stats = await getTransactionStats(startDate, endDate);
    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    res.status(500).json({
      error: "Gagal mengambil stats",
      details: error.message,
    });
  }
});

/**
 * GET /api/kasir/relay/:relayNumber/today
 * Ambil semua transaksi untuk relay tertentu hari ini
 */
router.get("/relay/:relayNumber/today", async (req, res) => {
  try {
    const { relayNumber } = req.params;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const prisma = getPrisma();
    const transactions = await prisma.transaction.findMany({
      where: {
        relay: parseInt(relayNumber),
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const totalRevenue = transactions.reduce((sum, t) => sum + t.totalAmount, 0);

    res.json({
      success: true,
      relay: relayNumber,
      count: transactions.length,
      totalRevenue,
      transactions,
    });
  } catch (error) {
    res.status(500).json({
      error: "Gagal mengambil transaksi relay hari ini",
      details: error.message,
    });
  }
});

/**
 * GET /api/kasir/health
 * Check status database dan sync queue
 */
router.get("/health", async (req, res) => {
  try {
    const prisma = getPrisma();
    const totalTransactions = await prisma.transaction.count();
    const unsyncedCount = await prisma.transaction.count({
      where: { isSynced: false },
    });

    res.json({
      success: true,
      database: "connected",
      totalTransactions,
      unsyncedCount,
      offlineQueueEmpty: unsyncedCount === 0,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      database: "disconnected",
      error: error.message,
    });
  }
});

export default router;
