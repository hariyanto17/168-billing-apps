import { DocumentReference } from "firebase-admin/firestore";
import {
  MIN_BILLABLE_MINUTES,
  MIN_TRANSACTION_AMOUNT,
} from "../config/constants";
import { getDb } from "../config/firebase";
import { Reservations, TransactionType } from "../utils/interface";
import { logger } from "./logger";
import { checkPrinterAvailable, printerService } from "./printer";

export interface TransactionData {
  relay: number;
  startTime: number | Date | string;
  endTime: number | Date | string;
  totalAmount: number;
  pricingType?: string;
  promoName?: string | null;
  [key: string]: any;
}

export const saveTransaction = async (
  data: TransactionData
): Promise<DocumentReference | undefined> => {
  const db = getDb();
  if (!db) return;
  let transactionData;
  let vipTransactionId: string | undefined;

  try {
    const {
      relay,
      startTime,
      endTime,
      totalAmount,
      pricingType,
      promoName,
      ...otherData
    } = data;

    // Sanitize otherData: Firestore rejects undefined values. Convert undefined -> null
    const sanitizedOther: Record<string, any> = {};
    for (const [k, v] of Object.entries(otherData)) {
      sanitizedOther[k] = v === undefined ? null : v;
    }

    // Basic validation & coercion to avoid storing invalid timestamps
    const parseTime = (t: number | Date | string): number | null => {
      if (t instanceof Date && !Number.isNaN(t.getTime())) return t.getTime();
      if (typeof t === "number" && Number.isFinite(t)) return t;
      if (typeof t === "string" && !Number.isNaN(Date.parse(t)))
        return Date.parse(t);
      return null;
    };

    const s = parseTime(startTime);
    const e = parseTime(endTime);

    if (s === null || e === null) {
      logger.warn(
        "   [Firestore] Warning: startTime or endTime invalid, skipping duration calc",
        { relay, startTime, endTime }
      );
    }

    // Compute durationSeconds once (if both timestamps valid)
    let durationSeconds: number | null = null;
    if (s !== null && e !== null) {
      durationSeconds = Math.round((e - s) / 1000);
    }

    let safeAmount = Number.isFinite(Number(totalAmount))
      ? Number(totalAmount)
      : 0;
    // Enforce minimum transaction amount only when duration >= MIN_BILLABLE_MINUTES
    if (
      durationSeconds !== null &&
      durationSeconds >= MIN_BILLABLE_MINUTES * 60
    ) {
      safeAmount = Math.max(safeAmount, MIN_TRANSACTION_AMOUNT);
    }

    // // Prepare VIP backend transaction data
    // const vipTransactionData = {
    //   createBy: sanitizedOther.createBy || "system",
    //   customerName: sanitizedOther.customerName || "Guest",
    //   switch: relay,
    //   startTime: s !== null ? new Date(s).toISOString() : new Date().toISOString(),
    //   endTime: e !== null ? new Date(e).toISOString() : new Date().toISOString(),
    //   durationSeconds: durationSeconds || 0,
    //   paymentType: sanitizedOther.paymentType || "cash",
    //   transactionType: sanitizedOther.transactionType || "PS",
    //   paymentOption: sanitizedOther.paymentOption || "now",
    //   selectedPromoId: sanitizedOther.selectedPromoId || null,
    //   totalAmount: safeAmount,
    //   pricingType: pricingType || "regular",
    //   promoName: promoName || null,
    //   note: sanitizedOther.note || null,
    //   previousTransactionId: sanitizedOther.previousTransactionId || null,
    //   relatedTransactionId: sanitizedOther.relatedTransactionId || `FB-${Date.now()}-${relay}`,
    //   tableNumber: sanitizedOther.tableNumber || relay.toString(),
    // };

    // // 1. Hit backend-vip-1 to create transaction
    // try {
    //   const vipResponse = await vipBackendApi.post("/transaction", vipTransactionData);
    //   vipTransactionId = vipResponse.data?.data?.id;
    //   logger.info("[VIP Backend] Transaction created successfully", { id: vipTransactionId });
    // } catch (vipError: any) {
    //   logger.error("[VIP Backend] Failed to create transaction", {
    //     error: vipError.response?.data || vipError.message,
    //     data: vipTransactionData
    //   });
    //   // Continue with Firebase save even if VIP backend fails
    // }

    transactionData = {
      ...sanitizedOther,
      startTime: s !== null ? new Date(s) : null,
      endTime: e !== null ? new Date(e) : null,
      createdAt: new Date(),
      totalAmount: safeAmount,
      pricingType: pricingType || "unknown",
      promoName: promoName || null,
      durationSeconds,
      switch: relay,
      vipTransactionId: vipTransactionId || null,
    };
    const docRef = await db.collection("transactions").add(transactionData);

    // // 2. If VIP transaction was created and Firebase save successful, sync status
    // if (vipTransactionId) {
    //   try {
    //     await vipBackendApi.patch(`/transaction/sync/${vipTransactionId}`);
    //     logger.info("[VIP Backend] Transaction synced successfully", { id: vipTransactionId });
    //   } catch (syncError: any) {
    //     logger.error("[VIP Backend] Failed to sync transaction", {
    //       error: syncError.response?.data || syncError.message,
    //       id: vipTransactionId
    //     });
    //   }
    // }

    // 3. Print receipt (printer will auto-initialize if needed)
    try {
      // Calculate price per hour from total amount and duration
      const hours = durationSeconds ? durationSeconds / 3600 : 0;
      const pricePerHour = hours > 0 ? Math.round(safeAmount / hours) : 0;

      printerService({
        cashierName: sanitizedOther.createBy || "Kasir",
        customerName: sanitizedOther.customerName || "Guest",
        peiceHour: pricePerHour,
        runningTimeSeconds: durationSeconds || 0,
        totalAmount: safeAmount,
        table: relay.toString(),
        roomName: 'vip-2',
      });
      logger.info("[Printer] Receipt printed successfully", { relay });
    } catch (printError: any) {
      logger.error("[Printer] Failed to print receipt", {
        error: printError.message,
        relay
      });
    }

    return docRef;
  } catch (err) {
    logger.error("[Firestore] Error saving transaction:", err);
    logger.info("[Firestore] transactionData:", transactionData);
    return undefined;
  }
};

export const getTableBySwitchAndType = async (
  switchId: number,
  type: TransactionType
) => {
  const db = getDb();
  if (!db) return;

  const tablesRef = db.collection("tables");
  const tableQuery = tablesRef
    .where("switch", "==", switchId)
    .where("type", "==", type); // This 'type' refers to the parameter, not the 'type' field in the document
  const tableSnapshot = await tableQuery.get();

  const tableDoc = tableSnapshot.docs[0];
  const pricingTiers = tableDoc.data().pricingTiers || [];
  const tableId = tableDoc.id;
  return { pricingTiers, tableId };
};

export const getAllReservation = async () => {
  const db = getDb();
  if (!db) return;
  const reservationsRef = db.collection("reservations");
  const reservationsSnapshot = await reservationsRef.get();
  const reservations = reservationsSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  return reservations as Reservations[];
};

export const deleteReservationById = async (reservationId: string) => {
  const db = getDb();
  if (!db) return;
  const reservationRef = db.collection("reservations").doc(reservationId);
  await reservationRef.delete();
};
