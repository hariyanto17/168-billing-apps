import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, memoryLocalCache } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

// Firebase still used for authentication only (not for data storage)
// Silently skip validation - auth pages will handle missing config
const requiredConfig = Object.values(firebaseConfig)
if (requiredConfig.some((value) => value === undefined)) {
  console.warn('Firebase config missing - Authentication features may not work')
}

// Mencegah inisialisasi ulang di Next.js
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp()

// Initialize Firestore with memory cache to disable offline persistence
export const firestoreDb = initializeFirestore(app, {
  localCache: memoryLocalCache(),
})

export const firebaseAuth = getAuth(app)
