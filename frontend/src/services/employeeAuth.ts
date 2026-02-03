// frontend/src/services/employeeAuth.ts
/**
 * Employee Authentication Service
 * Uses Firebase Auth for password management
 * Validates user in PostgreSQL (Backend-VIP-1) to check if activated
 */

import {
  signInWithEmailAndPassword,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth'
import { firebaseAuth } from '@/config/firebase'
import axios from 'axios'

const VIP_BASE_URL =
  process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://192.168.1.57:1168'

const vipClient = axios.create({
  baseURL: VIP_BASE_URL,
  timeout: 10000,
})

interface EmployeeUser {
  id: string
  uid: string
  email: string
  name: string
  role: string
  isActive: boolean
}

class EmployeeAuthService {
  /**
   * Login employee with email and password
   * 1. Authenticate with Firebase
   * 2. Verify user exists in PostgreSQL and is activated
   */
  async loginEmployee(email: string, password: string): Promise<EmployeeUser> {
    try {
      // 1. Authenticate with Firebase
      const result = await signInWithEmailAndPassword(
        firebaseAuth,
        email,
        password
      )
      const firebaseUser = result.user

      // 2. Verify user in PostgreSQL
      const response = await vipClient.get(
        `/api/users/${firebaseUser.uid}/verify`
      )
      const dbUser = response.data.data

      // 3. Check if user is activated
      if (!dbUser.isActive) {
        throw new Error('User account is not activated. Please contact admin.')
      }

      return {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
        isActive: dbUser.isActive,
      }
    } catch (error: any) {
      console.error('[EmployeeAuth] Login error:', error)

      // Handle Firebase auth errors
      if (error.code === 'auth/user-not-found') {
        throw new Error('User not found')
      } else if (error.code === 'auth/wrong-password') {
        throw new Error('Invalid password')
      } else if (error.code === 'auth/invalid-email') {
        throw new Error('Invalid email')
      } else if (error.message?.includes('not activated')) {
        throw error
      } else if (error.response?.status === 404) {
        throw new Error('User not found in system')
      }

      throw new Error(error.message || 'Login failed')
    }
  }

  /**
   * Get current user from Firebase
   */
  async getCurrentUser(): Promise<EmployeeUser | null> {
    return new Promise((resolve) => {
      const unsubscribe = firebaseAuth.onAuthStateChanged(
        async (firebaseUser) => {
          unsubscribe()
          if (firebaseUser) {
            try {
              const response = await vipClient.get(
                `/api/users/${firebaseUser.uid}/verify`
              )
              const dbUser = response.data.data
              resolve({
                id: dbUser.id,
                uid: dbUser.uid,
                email: dbUser.email,
                name: dbUser.name,
                role: dbUser.role,
                isActive: dbUser.isActive,
              })
            } catch (error) {
              console.error('[EmployeeAuth] Error verifying user:', error)
              resolve(null)
            }
          } else {
            resolve(null)
          }
        }
      )
    })
  }

  /**
   * Logout employee
   */
  async logoutEmployee(): Promise<void> {
    await signOut(firebaseAuth)
  }

  /**
   * Get Firebase user (for token)
   */
  getFirebaseUser(): FirebaseUser | null {
    return firebaseAuth.currentUser
  }

  /**
   * Get Firebase ID token for API calls (if needed)
   */
  async getIdToken(): Promise<string | null> {
    if (firebaseAuth.currentUser) {
      return await firebaseAuth.currentUser.getIdToken()
    }
    return null
  }
}

export const employeeAuthService = new EmployeeAuthService()
export default employeeAuthService
