// frontend/src/services/employeeApiClient.ts
/**
 * Employee API Client
 * Handles all communication with Backend-VIP-1 API
 * Used by employee frontend running on local VIP-2
 * Falls back gracefully when network is down (offline-first)
 */

import axios, { AxiosInstance } from 'axios'

const API_BASE_URL =
  process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://192.168.1.57:1168'

class EmployeeApiClient {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        console.error('[EmployeeAPI] Error:', {
          status: error.response?.status,
          message: error.message,
          url: error.config?.url,
        })
        throw error
      }
    )
  }

  // ===== TABLES =====
  async getTables() {
    const response = await this.client.get('/api/tables')
    return response.data.data
  }

  async getTableById(id: string) {
    const response = await this.client.get(`/api/tables/${id}`)
    return response.data.data
  }

  // ===== PROMOS =====
  async getPromos() {
    const response = await this.client.get('/api/promos')
    return response.data.data
  }

  async getPromoById(id: string) {
    const response = await this.client.get(`/api/promos/${id}`)
    return response.data.data
  }

  // ===== USERS (Employee Login) =====
  async verifyUser(uid: string) {
    const response = await this.client.get(`/api/users/${uid}/verify`)
    return response.data.data
  }

  // ===== TRANSACTIONS =====
  async createTransaction(data: any) {
    const response = await this.client.post('/transaction', data)
    return response.data.data
  }

  async getTransactions(filters?: any) {
    const response = await this.client.get('/transaction', {
      params: filters,
    })
    return response.data.data
  }

  async getTransactionById(id: string) {
    const response = await this.client.get(`/transaction/${id}`)
    return response.data.data
  }

  async getUnpaidTransactions() {
    const response = await this.client.get('/transaction/unpaid')
    return response.data.data
  }

  async updateTransactionPayment(
    id: string,
    data: {
      paymentType?: 'tunai' | 'qris' | 'bb'
      customerName?: string
    }
  ) {
    const response = await this.client.patch(`/transaction/${id}/payment`, data)
    return response.data.data
  }

  // ===== RESERVATIONS =====
  async getReservations(filters?: any) {
    const response = await this.client.get('/api/reservations', {
      params: filters,
    })
    return response.data.data
  }

  async createReservation(data: any) {
    const response = await this.client.post('/api/reservations', data)
    return response.data.data
  }

  async updateReservation(id: string, data: any) {
    const response = await this.client.patch(`/api/reservations/${id}`, data)
    return response.data.data
  }

  async deleteReservation(id: string) {
    const response = await this.client.delete(`/api/reservations/${id}`)
    return response.data
  }

  // ===== OFFLINE CHECK =====
  async isOnline(): Promise<boolean> {
    try {
      await this.client.get('/api/tables')
      return true
    } catch (error) {
      return false
    }
  }

  // ===== BATCH OPERATIONS =====
  async syncBatchTransactions(transactions: any[]) {
    const response = await this.client.post('/api/transactions/batch', {
      transactions,
    })
    return response.data.data
  }
}

// Export singleton instance
export const employeeApiClient = new EmployeeApiClient()
export default employeeApiClient
