import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getDatabase } from 'firebase/database'
import { initializeFirestore, memoryLocalCache } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

// Validasi untuk memastikan semua variabel env ada
const requiredConfig = Object.values(firebaseConfig)
if (requiredConfig.some((value) => value === undefined)) {
  console.log('requiredConfig', requiredConfig)
  console.error('Firebase config is missing environment variables.')
  // Anda bisa melempar error di sini jika mau
  // throw new Error('Firebase config is missing environment variables.');
}

// Mencegah inisialisasi ulang di Next.js
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp()

// Initialize Firestore with memory cache to disable offline persistence
export const firestoreDb = initializeFirestore(app, {
  localCache: memoryLocalCache(),
})

// Initialize Realtime Database
export const realtimeDb = getDatabase(app)

export const firebaseAuth = getAuth(app)
