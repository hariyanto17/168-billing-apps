import { createApi } from '@reduxjs/toolkit/query/react'
import { localBaseQuery } from './localBaseQuery'

export interface LocalProduct {
  id: string
  name: string
  description: string | null
  imageUrl: string | null
  categoryId: string
  price: number
  stockOnHand: number
  isAvailable: boolean
  category: { id: string; name: string }
}

export interface ProductSale {
  id: string
  billingSessionId?: string | null
  orderType: 'table' | 'cafe' | 'courier'
  paymentOption: 'now' | 'later'
  customerName: string | null
  relayNumber?: number | null
  cashierName: string
  totalAmount: number
  note: string | null
  createdAt: string
  items: Array<{
    id: string
    productId: string
    productName: string
    categoryName?: string
    quantity: number
    unitPrice: number
    lineTotal: number
  }>
  payments: Array<{
    id: string
    paymentType: 'tunai' | 'transfer'
    amount: number
    createdAt: string
  }>
}

interface ApiResponse<T> {
  status: 'success' | 'error'
  message: string
  data: T
}

export const productApi = createApi({
  reducerPath: 'productApi',
  baseQuery: localBaseQuery,
  tagTypes: ['Products', 'ProductSales'],
  endpoints: (builder) => ({
    getProducts: builder.query<ApiResponse<LocalProduct[]>, void>({
      query: () => '/products',
      providesTags: ['Products'],
    }),
    createProductSale: builder.mutation<
      ApiResponse<ProductSale>,
      {
        saleId: string
        items: Array<{ productId: string; quantity: number }>
        payments: Array<{ paymentType: 'tunai' | 'transfer'; amount: number }>
        orderType: 'cafe' | 'courier'
        paymentOption: 'now' | 'later'
        customerName: string
      }
    >({
      query: (body) => ({
        url: '/product-sales',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Products', 'ProductSales'],
    }),
    createTableCafeOrder: builder.mutation<
      ApiResponse<ProductSale>,
      {
        saleId: string
        tableId: string
        items: Array<{ productId: string; quantity: number }>
        paymentOption?: 'now' | 'later'
        paymentType?: 'tunai' | 'transfer'
      }
    >({
      query: (body) => ({
        url: '/product-sales/cafe-order',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Products', 'ProductSales'],
    }),
    getProductOpenBills: builder.query<ApiResponse<ProductSale[]>, void>({
      query: () => '/product-sales/open-bills',
      providesTags: ['ProductSales'],
    }),
    printProductBillPreview: builder.mutation<
      ApiResponse<{ id: string }>,
      string
    >({
      query: (id) => ({
        url: `/product-sales/${id}/print-preview`,
        method: 'POST',
      }),
    }),
    payProductSale: builder.mutation<
      ApiResponse<ProductSale>,
      { id: string; paymentType: 'tunai' | 'transfer' }
    >({
      query: ({ id, paymentType }) => ({
        url: `/product-sales/${id}/payment`,
        method: 'POST',
        body: { paymentType },
      }),
      invalidatesTags: ['ProductSales', 'Products'],
    }),
    updateProductSalePaymentMethod: builder.mutation<
      ApiResponse<ProductSale>,
      { id: string; paymentType: 'tunai' }
    >({
      query: ({ id, paymentType }) => ({
        url: `/product-sales/${id}/payment-method`,
        method: 'PATCH',
        body: { paymentType },
      }),
      invalidatesTags: ['ProductSales'],
    }),
    getProductSales: builder.query<
      ApiResponse<ProductSale[]>,
      { startDate?: string; endDate?: string } | void
    >({
      query: (params) => {
        if (!params) return '/product-sales'
        const query = new URLSearchParams()
        if (params.startDate) query.set('startDate', params.startDate)
        if (params.endDate) query.set('endDate', params.endDate)
        const queryString = query.toString()
        return `/product-sales${queryString ? `?${queryString}` : ''}`
      },
      providesTags: ['ProductSales'],
    }),
  }),
})

export const {
  useGetProductsQuery,
  useCreateProductSaleMutation,
  useCreateTableCafeOrderMutation,
  useGetProductOpenBillsQuery,
  usePrintProductBillPreviewMutation,
  usePayProductSaleMutation,
  useUpdateProductSalePaymentMethodMutation,
  useGetProductSalesQuery,
} = productApi
