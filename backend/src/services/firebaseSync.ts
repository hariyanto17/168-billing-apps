// backend/src/services/firebaseSync.ts
import { getDb } from "../config/firebase";
import vipBackendApi from "../utils/axios";
import { logger } from "./logger";

let unsubscribeFunctions: Array<() => void> = [];

/**
 * One-shot sync: Tables
 * Used by cron to reduce realtime reads
 */
export const syncTablesOnce = async () => {
  const db = getDb();
  if (!db) {
    logger.error("[Firestore Sync] Firebase not initialized");
    return;
  }

  try {
    const snapshot = await db.collection("tables").get();
    logger.info(
      `[Firestore Sync] Tables cron sync: ${snapshot.docs.length} docs`,
    );

    for (const doc of snapshot.docs) {
      const docData = doc.data();
      const docId = doc.id;

      try {
        await vipBackendApi.post("/api/tables", {
          id: docId,
          name: docData.name,
          switch: docData.switch,
          type: docData.type,
          pricingTiers: docData.pricingTiers || [],
        });
        logger.info(`[Firestore Sync] Table ${docId} synced to PostgreSQL`);
      } catch (error) {
        logger.error(`[Firestore Sync] Failed to sync table ${docId}:`, error);
      }
    }
  } catch (error) {
    logger.error("[Firestore Sync] Error during tables cron sync:", error);
  }
};

/**
 * One-shot sync: Promos
 */
export const syncPromosOnce = async () => {
  const db = getDb();
  if (!db) {
    logger.error("[Firestore Sync] Firebase not initialized");
    return;
  }

  try {
    const snapshot = await db.collection("promos").get();
    logger.info(
      `[Firestore Sync] Promos cron sync: ${snapshot.docs.length} docs`,
    );

    for (const doc of snapshot.docs) {
      const docData = doc.data();
      const docId = doc.id;

      try {
        await vipBackendApi.post("/api/promos", {
          id: docId,
          name: docData.name,
          totalHour: docData.totalHour,
          price: docData.price,
          promoCode: docData.promoCode || null,
        });
        logger.info(`[Firestore Sync] Promo ${docId} synced to PostgreSQL`);
      } catch (error) {
        logger.error(`[Firestore Sync] Failed to sync promo ${docId}:`, error);
      }
    }
  } catch (error) {
    logger.error("[Firestore Sync] Error during promos cron sync:", error);
  }
};

/**
 * One-shot sync: Users
 */
export const syncUsersOnce = async () => {
  const db = getDb();
  if (!db) {
    logger.error("[Firestore Sync] Firebase not initialized");
    return;
  }

  try {
    const snapshot = await db.collection("users").get();
    logger.info(
      `[Firestore Sync] Users cron sync: ${snapshot.docs.length} docs`,
    );

    for (const doc of snapshot.docs) {
      const docData = doc.data();
      const docId = doc.id; // Firebase UID

      try {
        await vipBackendApi.patch(`/api/users/${docId}`, {
          uid: docId,
          email: docData.email,
          name: docData.name,
          role: docData.role,
          isActive: docData.isActive || false,
        });
        logger.info(`[Firestore Sync] User ${docId} synced to PostgreSQL`);
      } catch (error) {
        logger.error(`[Firestore Sync] Failed to sync user ${docId}:`, error);
      }
    }
  } catch (error) {
    logger.error("[Firestore Sync] Error during users cron sync:", error);
  }
};

/**
 * Deprecated realtime listeners removed.
 * Cron-based sync is used instead.
 */
export const initializeFirestoreSync = () => {
  logger.info("[Firestore Sync] Realtime listeners disabled (cron only)");
};

export const cleanupFirestoreSync = () => {
  unsubscribeFunctions = [];
};
