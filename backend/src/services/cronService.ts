import cron from "node-cron";
import { logger } from "./logger";
import { getAllReservation, deleteReservationById } from "./firebaseService";
import vipBackendApi from "../utils/axios";
import { getDb } from "../config/firebase";
import { syncTablesOnce, syncPromosOnce, syncUsersOnce } from "./firebaseSync";

// Fungsi untuk membersihkan reservasi lama
const cleanupOldReservations = async () => {
  logger.info("Running cron job: Cleaning up old reservations...");
  try {
    const reservations = await getAllReservation();
    if (!reservations || reservations.length === 0) {
      logger.info("No reservations found to clean up.");
      return;
    }

    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    let deletedCount = 0;

    for (const reservation of reservations) {
      // Field 'createdAt' dari Firestore adalah objek Timestamp, kita ubah ke Date
      const createdAtDate = reservation.createdAt.toDate();

      if (createdAtDate < twentyFourHoursAgo) {
        logger.info(
          `Deleting reservation ${
            reservation.id
          } created at ${createdAtDate.toISOString()}`,
        );
        await deleteReservationById(reservation.id);
        deletedCount++;
      }
    }

    logger.info(`Successfully deleted ${deletedCount} old reservations.`);
  } catch (error) {
    logger.error("Error during old reservations cleanup cron job:", error);
  }
};

export const startReservationCleanupCron = () => {
  // '0 17 * * *' = jalankan setiap hari jam 17:00
  cron.schedule("0 17 * * *", cleanupOldReservations, {
    timezone: "Asia/Jakarta",
  });
  logger.info(
    "Reservation cleanup cron job scheduled to run daily at 17:00 (Asia/Jakarta).",
  );
};

// Fungsi untuk sync transaksi dari VIP backend ke Firebase
const syncUnsyncedTransactions = async () => {
  logger.info("Running cron job: Syncing unsynced transactions to Firebase...");
  try {
    // Get unsynced transactions from VIP backend
    const response = await vipBackendApi.get("/transaction/unsynced");
    const unsyncedTransactions = response.data?.data || [];

    if (!unsyncedTransactions || unsyncedTransactions.length === 0) {
      logger.info("No unsynced transactions found.");
      return;
    }

    logger.info(`Found ${unsyncedTransactions.length} unsynced transactions.`);

    const db = getDb();
    if (!db) {
      logger.error("Firebase DB not available.");
      return;
    }

    let successCount = 0;
    let failCount = 0;

    for (const transaction of unsyncedTransactions) {
      try {
        // Save to Firebase
        const transactionData = {
          startTime: transaction.startTime
            ? new Date(transaction.startTime)
            : null,
          endTime: transaction.endTime ? new Date(transaction.endTime) : null,
          createdAt: new Date(),
          totalAmount: transaction.totalAmount,
          pricingType: transaction.pricingType,
          promoName: transaction.promoName || null,
          durationSeconds: transaction.durationSeconds,
          switch: transaction.switch,
          createBy: transaction.createBy,
          customerName: transaction.customerName,
          paymentType: transaction.paymentType,
          transactionType: transaction.transactionType,
          paymentOption: transaction.paymentOption,
          selectedPromoId: transaction.selectedPromoId || null,
          note: transaction.note || null,
          previousTransactionId: transaction.previousTransactionId || null,
          relatedTransactionId: transaction.relatedTransactionId,
          tableNumber: transaction.tableNumber,
          vipTransactionId: transaction.id,
          syncedFromCron: true,
        };

        await db.collection("transactions").add(transactionData);

        // Mark as synced in VIP backend
        await vipBackendApi.patch(`/transaction/sync/${transaction.id}`);

        successCount++;
        logger.info(`Successfully synced transaction ${transaction.id}`);
      } catch (error: any) {
        failCount++;
        logger.error(`Failed to sync transaction ${transaction.id}:`, {
          error: error.response?.data || error.message,
        });
      }
    }

    logger.info(
      `Transaction sync completed. Success: ${successCount}, Failed: ${failCount}`,
    );
  } catch (error: any) {
    logger.error("Error during transaction sync cron job:", {
      error: error.response?.data || error.message,
    });
  }
};

export const startTransactionSyncCron = () => {
  // '30 * * * *' = jalankan setiap jam pada menit ke-30 (1:30, 2:30, 3:30, dst.)
  cron.schedule("30 * * * *", syncUnsyncedTransactions, {
    timezone: "Asia/Jakarta",
  });
  logger.info(
    "Transaction sync cron job scheduled to run every hour at :30 (Asia/Jakarta).",
  );
};

// Fungsi untuk sync master data Firestore -> PostgreSQL via cron
const syncFirestoreMasterData = async () => {
  logger.info("Running cron job: Syncing Firestore master data...");
  await syncTablesOnce();
  await syncPromosOnce();
  await syncUsersOnce();
};

export const startFirestoreSyncCron = () => {
  // '*/5 * * * *' = setiap 5 menit
  cron.schedule("*/5 * * * *", syncFirestoreMasterData, {
    timezone: "Asia/Jakarta",
  });
  logger.info(
    "Firestore sync cron job scheduled to run every 5 minutes (Asia/Jakarta).",
  );
};
