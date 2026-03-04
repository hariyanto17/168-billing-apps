import { ApiResponse, ApiResponseSuccess } from '@/utils/interface'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { Transaction } from '@shared-types/transaction'

const VIP1_BASE_URL =
  process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'



export interface UpdateTransactionPaymentRequest {
  paymentType?: 'tunai' | 'qris' | 'bb'
  customerName?: string
}

export interface SplitPaymentRequest {
  payments: {
    paymentType: 'tunai' | 'qris'
    amount: number
  }[]
  customerName?: string
}

export const transactionApi = createApi({
  reducerPath: 'transactionApi',
  baseQuery: fetchBaseQuery({
    baseUrl: `${VIP1_BASE_URL}/api`,
  }),
  tagTypes: ['Transaction'],
  endpoints: (builder) => ({


    // Get all transactions with optional query params
    getTransactions: builder.query<
      ApiResponseSuccess<Transaction[]>,
      { startDate?: string; endDate?: string; createBy?: string; userName?: string } | void
    >({
      query: (params) => {
        if (!params) return '/transaction'
        const queryParams = new URLSearchParams()
        if (params.startDate) queryParams.append('startDate', params.startDate)
        if (params.endDate) queryParams.append('endDate', params.endDate)
        if (params.createBy) queryParams.append('createBy', params.createBy)
        if (params.userName) queryParams.append('userName', params.userName)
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

    // Process split payment
    processSplitPayment: builder.mutation<
      ApiResponse<{ success: boolean }>,
      { id: string; data: SplitPaymentRequest }
    >({
      query: ({ id, data }) => ({
        url: `/transaction/${id}/split-payment`,
        method: 'POST',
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
  useGetTransactionsQuery,
  useGetTransactionByIdQuery,
  useGetUnpaidTransactionsQuery,
  useGetUnsyncedTransactionsQuery,
  useUpdateTransactionPaymentMutation,
  useProcessSplitPaymentMutation,
  useSyncTransactionMutation,
} = transactionApi
