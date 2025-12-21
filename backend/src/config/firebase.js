import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import { FIREBASE_SERVICE_ACCOUNT } from "./constants.js";

let db = null;

export const initializeFirebase = () => {
  if (fs.existsSync(FIREBASE_SERVICE_ACCOUNT)) {
    try {
      const serviceAccount = JSON.parse(
        fs.readFileSync(FIREBASE_SERVICE_ACCOUNT, "utf8")
      );
      initializeApp({
        credential: cert(serviceAccount),
      });
      db = getFirestore();
      console.log("=> Firebase Firestore terkoneksi.");
      return true;
    } catch (error) {
      console.error("!!! Gagal inisialisasi Firebase:", error.message);
      return false;
    }
  } else {
    console.log(
      "=> Warning: serviceAccountKey.json tidak ditemukan. Fitur log Firestore non-aktif."
    );
    return false;
  }
};

export const getDb = () => db;
