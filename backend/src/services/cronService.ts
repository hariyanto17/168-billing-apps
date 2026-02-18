import cron from "node-cron";
import vipBackendApi from "../utils/axios";
import { logger } from "./logger";
import { deleteReservationById, getAllReservation } from "./vip1ApiService";
import { getSafeDate } from '../../../shared/utils/getSafeDate';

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
      const createdAtDate = reservation.createdAt

      if (createdAtDate < twentyFourHoursAgo) {
        logger.info(
          `Deleting reservation ${reservation.id
          } created at ${createdAtDate.toISOString()}`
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

// Fungsi sync transaksi tidak diperlukan lagi karena backend VIP-2 langsung hit VIP-1 API
// yang menyimpan ke PostgreSQL. Tidak ada lagi sync ke Firebase.
// 
// // Fungsi untuk sync transaksi dari VIP backend ke Firebase
// const syncUnsyncedTransactions = async () => {
//   logger.info("Running cron job: Syncing unsynced transactions...");
//   // ... (function removed - no longer needed)
// };
//
// export const startTransactionSyncCron = () => {
//   // '30 * * * *' = jalankan setiap jam pada menit ke-30 (1:30, 2:30, 3:30, dst.)
//   cron.schedule("30 * * * *", syncUnsyncedTransactions, {
//     timezone: "Asia/Jakarta",
//   });
//   logger.info(
//     "Transaction sync cron job scheduled to run every hour at :30 (Asia/Jakarta)."
//   );
// };
