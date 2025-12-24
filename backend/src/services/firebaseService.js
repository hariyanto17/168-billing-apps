import { getDb } from "../config/firebase.js";
import { MIN_TRANSACTION_AMOUNT } from "../config/constants.js";
import { MIN_BILLABLE_MINUTES } from "../config/constants.js";

export const saveTransaction = async (data) => {
  const db = getDb();
  if (!db) return;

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
    const sanitizedOther = {};
    for (const [k, v] of Object.entries(otherData)) {
      sanitizedOther[k] = v === undefined ? null : v;
      if (v === undefined) {
        console.debug(
          `   [Firestore] Sanitized undefined field '${k}' -> null before save`
        );
      }
    }
    // Basic validation & coercion to avoid storing invalid timestamps
    const parseTime = (t) => {
      if (t instanceof Date && !Number.isNaN(t.getTime())) return t.getTime();
      if (typeof t === "number" && Number.isFinite(t)) return t;
      if (typeof t === "string" && !Number.isNaN(Date.parse(t)))
        return Date.parse(t);
      return null;
    };

    const s = parseTime(startTime);
    const e = parseTime(endTime);

    if (s === null || e === null) {
      console.warn(
        "   [Firestore] Warning: startTime or endTime invalid, skipping duration calc",
        { relay, startTime, endTime }
      );
    }

    // Compute durationSeconds once (if both timestamps valid)
    let durationSeconds = null;
    if (s !== null && e !== null) {
      durationSeconds = Math.round((e - s) / 1000);
    }

    let safeAmount = Number.isFinite(Number(totalAmount)) ? Number(totalAmount) : 0;
    // Enforce minimum transaction amount only when duration >= MIN_BILLABLE_MINUTES
    if (durationSeconds !== null && durationSeconds >= MIN_BILLABLE_MINUTES * 60) {
      safeAmount = Math.max(safeAmount, MIN_TRANSACTION_AMOUNT);
    }

    const docRef = await db.collection("transactions").add({
      ...sanitizedOther,
      startTime: s !== null ? new Date(s) : null,
      endTime: e !== null ? new Date(e) : null,
      createdAt: new Date(),
      totalAmount: safeAmount,
      pricingType: pricingType || "unknown",
      promoName: promoName || null,
      durationSeconds,
    });

    console.log(
      `   [Firestore] Log tersimpan: Relay ${relay}, Durasi ${durationSeconds !== null ? durationSeconds + 's' : 'n/a'}, Amount ${safeAmount} IDR, Type ${pricingType}${promoName ? ` (${promoName})` : ""
      }`
    );
    return docRef;
  } catch (err) {
    console.error("   [Firestore] Gagal menyimpan log:", err.message);
  }
};
