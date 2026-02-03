// backend/src/services/firebaseSync.ts
import { getDb } from "../config/firebase";
import vipBackendApi from "../utils/axios";
import { logger } from "./logger";

let unsubscribeFunctions: Array<() => void> = [];

/**
 * Listen to Firestore tables collection and sync changes to PostgreSQL
 */
export const syncTablesFromFirestore = () => {
  try {
    const db = getDb();
    if (!db) {
      logger.error("[Firestore Sync] Firebase not initialized");
      return;
    }

    logger.info("[Firestore Sync] Starting tables listener");

    const unsubscribe = db.collection("tables").onSnapshot(
      async (snapshot) => {
        logger.info(
          `[Firestore Sync] Tables snapshot received with ${snapshot.docs.length} docs`,
        );

        for (const change of snapshot.docChanges()) {
          const docData = change.doc.data();
          const docId = change.doc.id;

          try {
            if (change.type === "added" || change.type === "modified") {
              await vipBackendApi.post("/api/tables", {
                id: docId,
                name: docData.name,
                switch: docData.switch,
                type: docData.type,
                pricingTiers: docData.pricingTiers || [],
              });
              logger.info(
                `[Firestore Sync] Table ${docId} synced to PostgreSQL`,
              );
            } else if (change.type === "removed") {
              await vipBackendApi.delete(`/api/tables/${docId}`);
              logger.info(
                `[Firestore Sync] Table ${docId} removed from PostgreSQL`,
              );
            }
          } catch (error) {
            logger.error(
              `[Firestore Sync] Failed to sync table ${docId}:`,
              error,
            );
            // Continue with next document even if one fails
          }
        }
      },
      (error) => {
        logger.error("[Firestore Sync] Error in tables listener:", error);
      },
    );

    unsubscribeFunctions.push(unsubscribe);
  } catch (error) {
    logger.error("[Firestore Sync] Error setting up tables listener:", error);
  }
};

/**
 * Listen to Firestore promos collection and sync changes to PostgreSQL
 */
export const syncPromosFromFirestore = () => {
  try {
    const db = getDb();
    if (!db) {
      logger.error("[Firestore Sync] Firebase not initialized");
      return;
    }

    logger.info("[Firestore Sync] Starting promos listener");

    const unsubscribe = db.collection("promos").onSnapshot(
      async (snapshot) => {
        logger.info(
          `[Firestore Sync] Promos snapshot received with ${snapshot.docs.length} docs`,
        );

        for (const change of snapshot.docChanges()) {
          const docData = change.doc.data();
          const docId = change.doc.id;

          try {
            if (change.type === "added" || change.type === "modified") {
              await vipBackendApi.post("/api/promos", {
                id: docId,
                name: docData.name,
                totalHour: docData.totalHour,
                price: docData.price,
                promoCode: docData.promoCode || null,
              });
              logger.info(
                `[Firestore Sync] Promo ${docId} synced to PostgreSQL`,
              );
            } else if (change.type === "removed") {
              await vipBackendApi.delete(`/api/promos/${docId}`);
              logger.info(
                `[Firestore Sync] Promo ${docId} removed from PostgreSQL`,
              );
            }
          } catch (error) {
            logger.error(
              `[Firestore Sync] Failed to sync promo ${docId}:`,
              error,
            );
          }
        }
      },
      (error) => {
        logger.error("[Firestore Sync] Error in promos listener:", error);
      },
    );

    unsubscribeFunctions.push(unsubscribe);
  } catch (error) {
    logger.error("[Firestore Sync] Error setting up promos listener:", error);
  }
};

/**
 * Listen to Firestore users collection and sync changes to PostgreSQL
 */
export const syncUsersFromFirestore = () => {
  try {
    const db = getDb();
    if (!db) {
      logger.error("[Firestore Sync] Firebase not initialized");
      return;
    }

    logger.info("[Firestore Sync] Starting users listener");

    const unsubscribe = db.collection("users").onSnapshot(
      async (snapshot) => {
        logger.info(
          `[Firestore Sync] Users snapshot received with ${snapshot.docs.length} docs`,
        );

        for (const change of snapshot.docChanges()) {
          const docData = change.doc.data();
          const docId = change.doc.id; // Firebase UID

          try {
            if (change.type === "added" || change.type === "modified") {
              await vipBackendApi.patch(`/api/users/${docId}`, {
                uid: docId,
                email: docData.email,
                name: docData.name,
                role: docData.role,
                isActive: docData.isActive || false,
              });
              logger.info(
                `[Firestore Sync] User ${docId} synced to PostgreSQL`,
              );
            }
            // Note: We don't delete users from PostgreSQL automatically
          } catch (error) {
            logger.error(
              `[Firestore Sync] Failed to sync user ${docId}:`,
              error,
            );
          }
        }
      },
      (error) => {
        logger.error("[Firestore Sync] Error in users listener:", error);
      },
    );

    unsubscribeFunctions.push(unsubscribe);
  } catch (error) {
    logger.error("[Firestore Sync] Error setting up users listener:", error);
  }
};

/**
 * Initialize all Firestore sync listeners
 */
export const initializeFirestoreSync = () => {
  logger.info("[Firestore Sync] Initializing sync service");
  syncTablesFromFirestore();
  syncPromosFromFirestore();
  syncUsersFromFirestore();
};

/**
 * Clean up all listeners (call on shutdown)
 */
export const cleanupFirestoreSync = () => {
  logger.info("[Firestore Sync] Cleaning up listeners");
  unsubscribeFunctions.forEach((unsubscribe) => {
    try {
      unsubscribe();
    } catch (error) {
      logger.error("[Firestore Sync] Error cleaning up listener:", error);
    }
  });
  unsubscribeFunctions = [];
};
