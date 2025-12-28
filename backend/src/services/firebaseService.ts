import { getDb } from "../config/firebase";
import {
  MIN_TRANSACTION_AMOUNT,
  MIN_BILLABLE_MINUTES,
} from "../config/constants";
import { DocumentReference } from "firebase-admin/firestore";
import { logger } from "./logger";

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
      if (v === undefined) {
        console.debug(
          `   [Firestore] Sanitized undefined field '${k}' -> null before save`
        );
      }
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
    };
    const docRef = await db.collection("transactions").add(transactionData);
    console.log("transactionData", transactionData);
    return docRef;
  } catch (err) {
    logger.error("[Firestore] Error saving transaction:", err);
    logger.info("[Firestore] transactionData:", transactionData);
    return undefined;
  }
};
