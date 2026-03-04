// frontend/src/services/employeeAuth.ts
/**
 * Employee Authentication Service
 * Uses JWT token authentication with Backend-VIP-1
 */

import { ApiResponse } from '../utils/interface'
import axios from 'axios'

const VIP_BASE_URL =
  process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://192.168.1.57:1168'

const vipClient = axios.create({
  baseURL: VIP_BASE_URL,
  timeout: 10000,
})

// Add request interceptor to include JWT token
vipClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

interface EmployeeUser {
  id: string
  email: string
  name: string
  role: string
  isActive: boolean
}

interface LoginResponse {
  token: string
  user: EmployeeUser
}

class EmployeeAuthService {
  /**
   * Login employee with email and password
   */
  async loginEmployee(email: string, password: string): Promise<EmployeeUser> {
    try {
      const response = await vipClient.post<{ data: LoginResponse }>('/api/auth/login', {
        email,
        password,
      })

      const { token, user } = response.data.data

      // Save token to localStorage
      localStorage.setItem('auth_token', token)
      localStorage.setItem('user_data', JSON.stringify(user))

      return user
    } catch (error: any) {
      if (error.response?.status === 403) {
        throw new Error('Akun Anda belum diaktivasi. Silakan hubungi admin.')
      }
      throw new Error(error.response?.data?.message || 'Login gagal')
    }
  }

  /**
   * Get current user from localStorage
   */
  async getCurrentUser(): Promise<EmployeeUser | null> {
    try {
      const token = localStorage.getItem('auth_token')
      const userData = localStorage.getItem('user_data')
      if (!token || !userData) {
        return null
      }
      const user = JSON.parse(userData) as EmployeeUser
      return user
    } catch (error) {
      console.error('[EmployeeAuth] Error getting current user:', error)
      return null
    }
  }

  /**
   * Logout employee
   */
  async logoutEmployee(): Promise<void> {
    localStorage.removeItem('auth_token')
    localStorage.removeItem('user_data')
  }

  /**
   * Get JWT token for API calls
   */
  async getIdToken(): Promise<string | null> {
    return localStorage.getItem('auth_token')
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return !!localStorage.getItem('auth_token')
  }
}

export const employeeAuthService = new EmployeeAuthService()
export default employeeAuthService
