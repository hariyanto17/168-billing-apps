import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { TransactionDoc, ApiResponse, ApiResponseSuccess } from '@/utils/interface'

const VIP_BASE_URL =
  process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://localhost:3001'

export interface Transaction extends TransactionDoc {
  id: string
}

export interface CreateTransactionRequest {
  createBy: string
  customerName: string
  switch: number
  startTime: Date
  endTime: Date
  durationSeconds: number
  paymentType: 'tunai' | 'qris' | 'bb'
  transactionType: string
  paymentOption: string
  totalAmount: number
  pricingType: string
  tableNumber: string
  selectedPromoId?: string
  promoName?: string
  note?: string
  previousTransactionId?: string
  relatedTransactionId: string
}

export interface UpdateTransactionPaymentRequest {
  paymentType?: 'tunai' | 'qris' | 'bb'
  customerName?: string
}

export const transactionApi = createApi({
  reducerPath: 'transactionApi',
  baseQuery: fetchBaseQuery({
    baseUrl: VIP_BASE_URL,
  }),
  tagTypes: ['Transaction'],
  endpoints: (builder) => ({
    // Create transaction
    createTransaction: builder.mutation<ApiResponse<Transaction>, CreateTransactionRequest>({
      query: (payload) => ({
        url: '/transaction',
        method: 'POST',
        body: payload,
      }),
      invalidatesTags: ['Transaction'],
    }),

    // Get all transactions with optional query params
    getTransactions: builder.query<
      ApiResponseSuccess<Transaction[]>,
      { startDate?: string; endDate?: string; createBy?: string } | void
    >({
      query: (params) => {
        if (!params) return '/transaction'
        const queryParams = new URLSearchParams()
        if (params.startDate) queryParams.append('startDate', params.startDate)
        if (params.endDate) queryParams.append('endDate', params.endDate)
        if (params.createBy) queryParams.append('createBy', params.createBy)
        const queryString = queryParams.toString()
        return `/transaction${queryString ? `?${queryString}` : ''}`
      },
      providesTags: ['Transaction'],
    }),

    // Get transaction by ID
    getTransactionById: builder.query<ApiResponse<Transaction>, string>({
      query: (id) => `/transaction/${id}`,
      providesTags: (result, error, id) => [{ type: 'Transaction', id }],
    }),

    // Get unpaid transactions (paymentType = 'bb')
    getUnpaidTransactions: builder.query<ApiResponse<Transaction[]>, void>({
      query: () => '/transaction/unpaid',
      providesTags: ['Transaction'],
    }),

    // Get unsynced transactions
    getUnsyncedTransactions: builder.query<ApiResponse<Transaction[]>, void>({
      query: () => '/transaction/unsynced',
      providesTags: ['Transaction'],
    }),

    // Update transaction payment
    updateTransactionPayment: builder.mutation<
      ApiResponse<Transaction>,
      { id: string; data: UpdateTransactionPaymentRequest }
    >({
      query: ({ id, data }) => ({
        url: `/transaction/${id}/payment`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Transaction', id },
        'Transaction',
      ],
    }),

    // Sync transaction
    syncTransaction: builder.mutation<ApiResponse<Transaction>, string>({
      query: (id) => ({
        url: `/transaction/sync/${id}`,
        method: 'PATCH',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Transaction', id },
        'Transaction',
      ],
    }),
  }),
})

export const {
  useCreateTransactionMutation,
  useGetTransactionsQuery,
  useGetTransactionByIdQuery,
  useGetUnpaidTransactionsQuery,
  useGetUnsyncedTransactionsQuery,
  useUpdateTransactionPaymentMutation,
  useSyncTransactionMutation,
} = transactionApi
