// backend/src/services/transactionFirebaseSync.ts
import { getDb } from "../config/firebase";
import { logger } from "./logger";

/**
 * Sync transaction data from relayState to Firestore
 * Called when a transaction is completed
 */
export const syncTransactionToFirebase = async (
  relayId: number,
  transactionData: any,
) => {
  try {
    const db = getDb();
    if (!db) {
      logger.warn("[Transaction Sync] Firebase not initialized, skipping sync");
      return;
    }

    const docRef = db.collection("transactions").doc();
    const payload = {
      relayId,
      ...transactionData,
      syncedAt: new Date().toISOString(),
      source: "backend-vip-2",
    };

    await docRef.set(payload);
    logger.info(
      `[Transaction Sync] Transaction for relay${relayId} synced to Firestore:`,
      {
        docId: docRef.id,
        ...payload,
      },
    );
  } catch (error) {
    logger.error(
      `[Transaction Sync] Failed to sync transaction for relay${relayId}:`,
      error,
    );
    // Don't throw - allow relay operations to continue even if sync fails
  }
};

/**
 * Sync multiple transactions to Firestore
 */
export const syncTransactionsToFirebase = async (
  transactions: Array<{ relayId: number; data: any }>,
) => {
  try {
    const db = getDb();
    if (!db) {
      logger.warn("[Transaction Sync] Firebase not initialized, skipping sync");
      return;
    }

    for (const tx of transactions) {
      await syncTransactionToFirebase(tx.relayId, tx.data);
    }
  } catch (error) {
    logger.error("[Transaction Sync] Failed to sync transactions:", error);
  }
};

/**
 * Batch sync transactions (for better performance)
 */
export const batchSyncTransactionsToFirebase = async (
  transactions: Array<{ relayId: number; data: any }>,
) => {
  try {
    const db = getDb();
    if (!db) {
      logger.warn("[Transaction Sync] Firebase not initialized, skipping sync");
      return;
    }

    const batch = db.batch();

    for (const tx of transactions) {
      const docRef = db.collection("transactions").doc();
      const payload = {
        relayId: tx.relayId,
        ...tx.data,
        syncedAt: new Date().toISOString(),
        source: "backend-vip-2",
      };
      batch.set(docRef, payload);
    }

    await batch.commit();
    logger.info(
      `[Transaction Sync] Batch synced ${transactions.length} transactions to Firestore`,
    );
  } catch (error) {
    logger.error(
      "[Transaction Sync] Failed to batch sync transactions:",
      error,
    );
  }
};
