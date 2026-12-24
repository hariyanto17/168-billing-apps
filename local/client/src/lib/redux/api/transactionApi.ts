import { ApiResponse, ApiResponseSuccess } from '@/utils/interface'
import { createApi } from '@reduxjs/toolkit/query/react'
import { Transaction } from '@shared-types/transaction'
import { localBaseQuery } from './localBaseQuery'

export interface UpdateTransactionPaymentRequest {
  paymentType?: 'tunai' | 'transfer'
  customerName?: string
}

export interface FinanceDailySummary {
  dateLabel: string
  cashierName: string
  meja: { tunai: number; transfer: number }
  alcohol: { tunai: number; transfer: number }
  produk: { tunai: number; transfer: number }
  total: number
}

export const transactionApi = createApi({
  reducerPath: 'transactionApi',
  baseQuery: localBaseQuery,
  tagTypes: ['Transaction'],
  endpoints: (builder) => ({


    // Get all transactions with optional query params
    getTransactions: builder.query<
      ApiResponseSuccess<Transaction[]>,
      { startDate?: string; endDate?: string; createBy?: string; userName?: string } | void
    >({
      query: (params) => {
        if (!params) return '/transactions'
        const queryParams = new URLSearchParams()
        if (params.startDate) queryParams.append('startDate', params.startDate)
        if (params.endDate) queryParams.append('endDate', params.endDate)
        if (params.createBy) queryParams.append('createBy', params.createBy)
        if (params.userName) queryParams.append('userName', params.userName)
        const queryString = queryParams.toString()
        return `/transactions${queryString ? `?${queryString}` : ''}`
      },
      providesTags: ['Transaction'],
    }),

    // Get transaction by ID
    getTransactionById: builder.query<ApiResponse<Transaction>, string>({
      query: (id) => `/transactions/${id}`,
      providesTags: (result, error, id) => [{ type: 'Transaction', id }],
    }),

    // Get open bills (persisted with the legacy unpaid payment status).
    getOpenBillTransactions: builder.query<ApiResponse<Transaction[]>, void>({
      query: () => '/transactions/open-bills',
      providesTags: ['Transaction'],
    }),

    printOpenBillPreview: builder.mutation<ApiResponse<{ id: string }>, string>({
      query: (id) => ({
        url: `/transactions/${id}/print-preview`,
        method: 'POST',
      }),
    }),

    printFinanceDailySummary: builder.mutation<
      ApiResponse<FinanceDailySummary>,
      string
    >({
      query: (date) => ({
        url: '/finance/daily-summary/print',
        method: 'POST',
        body: { date },
      }),
    }),

    // Get unsynced transactions
    getUnsyncedTransactions: builder.query<ApiResponse<Transaction[]>, void>({
      query: () => '/transactions/unsynced',
      providesTags: ['Transaction'],
    }),

    // Update transaction payment
    updateTransactionPayment: builder.mutation<
      ApiResponse<Transaction>,
      { id: string; data: UpdateTransactionPaymentRequest }
    >({
      query: ({ id, data }) => ({
        url: `/transactions/${id}/payment`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Transaction', id },
        'Transaction',
      ],
    }),

    changeTransactionPaymentMethod: builder.mutation<
      ApiResponse<Transaction>,
      { id: string; paymentType: 'tunai' }
    >({
      query: ({ id, paymentType }) => ({
        url: `/transactions/${id}/payment-method`,
        method: 'PATCH',
        body: { paymentType },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Transaction', id },
        'Transaction',
      ],
    }),

  }),
})

export const {
  useGetTransactionsQuery,
  useGetTransactionByIdQuery,
  useGetOpenBillTransactionsQuery,
  usePrintOpenBillPreviewMutation,
  usePrintFinanceDailySummaryMutation,
  useGetUnsyncedTransactionsQuery,
  useUpdateTransactionPaymentMutation,
  useChangeTransactionPaymentMethodMutation,
} = transactionApi
