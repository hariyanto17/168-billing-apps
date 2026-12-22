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
      }
    >({
      query: (body) => ({
        url: '/product-sales',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Products', 'ProductSales'],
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
  useGetProductSalesQuery,
} = productApi
