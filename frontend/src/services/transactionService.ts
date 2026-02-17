// frontend/src/services/transactionService.ts
import axios from 'axios'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://192.168.1.57:1168'

const apiClient = axios.create({
    baseURL: VIP_BASE_URL,
    timeout: 10000,
})

// Add request interceptor to include JWT token
apiClient.interceptors.request.use((config) => {
    const token = localStorage.getItem('auth_token')
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
})

export interface Transaction {
    id: string
    createBy: string
    customerName: string
    switch: number
    startTime: string
    endTime: string
    durationSeconds: number
    paymentType: 'tunai' | 'qris' | 'bb'
    transactionType: string
    paymentOption: string
    selectedPromoId: string | null
    totalAmount: number
    pricingType: string
    promoName: string | null
    note: string | null
    previousTransactionId: string | null
    relatedTransactionId: string
    tableNumber: string
    createdAt: string
    updatedAt: string
}

export interface CreateTransactionDto {
    createBy: string
    customerName: string
    switch: number
    startTime: string
    endTime: string
    durationSeconds: number
    paymentType: 'tunai' | 'qris' | 'bb'
    transactionType: string
    paymentOption: string
    selectedPromoId?: string | null
    totalAmount: number
    pricingType: string
    promoName?: string | null
    note?: string | null
    previousTransactionId?: string | null
    relatedTransactionId: string
    tableNumber: string
}

export interface UpdateTransactionPaymentDto {
    paymentType?: 'tunai' | 'qris' | 'bb'
    customerName?: string
}

class TransactionService {
    async createTransaction(data: CreateTransactionDto): Promise<Transaction> {
        const response = await apiClient.post<{ data: Transaction }>('/transaction', data)
        return response.data.data
    }

    async getAllTransactions(): Promise<Transaction[]> {
        const response = await apiClient.get<{ data: Transaction[] }>('/transaction')
        return response.data.data
    }

    async getUnpaidTransactions(): Promise<Transaction[]> {
        const response = await apiClient.get<{ data: Transaction[] }>('/transaction/unpaid')
        return response.data.data
    }

    async getUnsyncedTransactions(): Promise<Transaction[]> {
        const response = await apiClient.get<{ data: Transaction[] }>('/transaction/unsynced')
        return response.data.data
    }

    async getTransactionById(id: string): Promise<Transaction> {
        const response = await apiClient.get<{ data: Transaction }>(`/transaction/${id}`)
        return response.data.data
    }

    async updateTransactionPayment(
        id: string,
        data: UpdateTransactionPaymentDto
    ): Promise<Transaction> {
        const response = await apiClient.patch<{ data: Transaction }>(
            `/transaction/payment/${id}`,
            data
        )
        return response.data.data
    }

    async syncTransaction(id: string): Promise<Transaction> {
        const response = await apiClient.patch<{ data: Transaction }>(`/transaction/sync/${id}`)
        return response.data.data
    }
}

export const transactionService = new TransactionService()
export default transactionService
