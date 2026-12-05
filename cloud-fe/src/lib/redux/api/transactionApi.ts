import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { CLOUD_API_BASE_URL } from './baseUrl'
import { Transaction } from '@shared-types/transaction'
import { ApiResponseSuccess } from '@/utils/interface'

interface SalesReportEnvelope {
  status: 'success'
  message: string
  data: {
    transactions: Array<
      Omit<Transaction, 'switch' | 'totalAmount' | 'payments'> & {
        branchId: string
        relayNumber: number
        totalAmount: number | string
        payments: Array<{
          id: string
          transactionId: string
          paymentType: 'tunai' | 'qris'
          amount: number | string
          createdAt: string
        }>
      }
    >
  }
}

export interface CloudTransactionQuery {
  startDate?: string
  endDate?: string
  branchId?: string
}

const toIsoBoundary = (value: string, endExclusive: boolean): string => {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = new Date(dateOnly ? `${value}T00:00:00.000Z` : value)
  if (!Number.isFinite(date.getTime())) {
    return value
  }
  if (dateOnly && endExclusive) date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString()
}

const defaultRange = (days: number): { startDate: string; endDate: string } => {
  const end = new Date()
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000)
  return {
    startDate: start.toISOString(),
    endDate: end.toISOString(),
  }
}

const buildReportUrl = (
  query: CloudTransactionQuery | void,
  fallbackDays = 30
): string => {
  const queryParams = query || {}
  const fallback = defaultRange(fallbackDays)
  const from = queryParams.startDate
    ? toIsoBoundary(queryParams.startDate, false)
    : fallback.startDate
  const to = queryParams.endDate
    ? toIsoBoundary(queryParams.endDate, true)
    : fallback.endDate
  const searchParams = new URLSearchParams({ from, to })
  if (queryParams.branchId) searchParams.set('branchId', queryParams.branchId)
  return `/reports/sales?${searchParams.toString()}`
}

const transformTransactions = (
  response: SalesReportEnvelope,
  query?: CloudTransactionQuery | void,
  openBillsOnly = false
): ApiResponseSuccess<Transaction[]> => {
  const params = query || {}
  const transactions = response.data.transactions
    .filter(
      (transaction) =>
        !params.branchId || transaction.branchId === params.branchId
    )
    .map(
      (transaction): Transaction => ({
        ...transaction,
        switch: transaction.relayNumber,
        startTime: new Date(transaction.startTime),
        endTime: new Date(transaction.endTime),
        createdAt: new Date(transaction.createdAt),
        updatedAt: new Date(transaction.updatedAt),
        totalAmount: Number(transaction.totalAmount),
        payments: (transaction.payments ?? []).map((payment) => ({
          ...payment,
          amount: Number(payment.amount),
          createdAt: new Date(payment.createdAt),
        })),
      })
    )
    .filter(
      (transaction) =>
        !openBillsOnly ||
        transaction.paymentStatus === 'unpaid' ||
        transaction.paymentStatus === 'partial'
    )
  return {
    status: 'success',
    message: response.message,
    data: transactions,
  }
}

export const transactionApi = createApi({
  reducerPath: 'transactionApi',
  baseQuery: fetchBaseQuery({
    baseUrl: CLOUD_API_BASE_URL,
    credentials: 'include',
  }),
  tagTypes: ['Transaction'],
  endpoints: (builder) => ({
    getTransactions: builder.query<
      ApiResponseSuccess<Transaction[]>,
      CloudTransactionQuery | void
    >({
      query: (params) => buildReportUrl(params),
      transformResponse: (response: SalesReportEnvelope, _meta, query) =>
        transformTransactions(response, query),
      providesTags: ['Transaction'],
    }),
    getOpenBillTransactions: builder.query<
      ApiResponseSuccess<Transaction[]>,
      { branchId?: string } | void
    >({
      query: (params) =>
        buildReportUrl(
          {
            ...defaultRange(365),
            branchId: params ? params.branchId : undefined,
          },
          365
        ),
      transformResponse: (response: SalesReportEnvelope, _meta, query) =>
        transformTransactions(
          response,
          query ? { branchId: query.branchId } : undefined,
          true
        ),
      providesTags: ['Transaction'],
    }),
  }),
})

export const {
  useGetTransactionsQuery,
  useGetOpenBillTransactionsQuery,
} = transactionApi
