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
          paymentType: 'tunai' | 'transfer'
          amount: number | string
          createdAt: string
        }>
      }
    >
    productSales: Array<{
      id: string
      billingSessionId?: string | null
      orderType: 'table' | 'cafe' | 'courier'
      customerName: string | null
      cashierName: string
      totalAmount: number | string
      note: string | null
      createdAt: string
      items: Array<{
        id: string
        productId: string
        productName: string
        categoryName?: string
        quantity: number
        unitPrice: number | string
        lineTotal: number | string
      }>
      payments: Array<{
        id: string
        saleId: string
        paymentType: 'tunai' | 'transfer'
        amount: number | string
        createdAt: string
      }>
    }>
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
  const tableTransactions = response.data.transactions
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
  const productTransactions: Transaction[] = (response.data.productSales ?? []).map(
    (sale) => {
      const createdAt = new Date(sale.createdAt)
      const payments = sale.payments.map((payment) => ({
        id: payment.id,
        transactionId: sale.id,
        paymentType: payment.paymentType,
        amount: Number(payment.amount),
        createdAt: new Date(payment.createdAt),
      }))
      return {
        id: sale.id,
        billingSessionId: sale.billingSessionId ?? undefined,
        cashierName: sale.cashierName,
        customerName: sale.customerName ?? '-',
        switch: 0,
        startTime: createdAt,
        endTime: createdAt,
        durationSeconds: 0,
        paymentType: payments[0]?.paymentType ?? 'tunai',
        paymentOption: 'now',
        paymentStatus: 'paid',
        pricingType: 'product',
        tableId: 'product',
        totalAmount: Number(sale.totalAmount),
        note: sale.note ?? undefined,
        createdAt,
        updatedAt: createdAt,
        payments,
        transactionKind: 'product',
        orderType: sale.orderType,
        items: sale.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          categoryName: item.categoryName,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          lineTotal: Number(item.lineTotal),
        })),
      }
    }
  )
  const transactions = [...tableTransactions, ...productTransactions].sort(
    (left, right) => right.endTime.getTime() - left.endTime.getTime()
  )
  const filteredTransactions = transactions
    .filter(
      (transaction) =>
        !openBillsOnly ||
        transaction.paymentStatus === 'unpaid' ||
        transaction.paymentStatus === 'partial'
    )
  return {
    status: 'success',
    message: response.message,
    data: filteredTransactions,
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
