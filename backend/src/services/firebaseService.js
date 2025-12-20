import { getDb } from "../config/firebase.js";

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

    const durationSeconds = Math.round((endTime - startTime) / 1000);

    await db.collection("transactions").add({
      ...otherData,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      createdAt: new Date(),
      totalAmount: totalAmount || 0,
      pricingType: pricingType || "unknown",
      promoName: promoName || undefined,
      durationSeconds,
    });

    console.log(
      `   [Firestore] Log tersimpan: Relay ${relay}, Durasi ${durationSeconds}s, Amount ${totalAmount} IDR, Type ${pricingType}${
        promoName ? ` (${promoName})` : ""
      }`
    );
  } catch (err) {
    console.error("   [Firestore] Gagal menyimpan log:", err.message);
  }
};
