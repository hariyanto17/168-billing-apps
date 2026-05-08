import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import type { ApiResponseSuccess } from '@/utils/interface'
import { PlayInLocation } from '@shared-types/common'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'

// Types for Product Order
export interface ProductOrderItem {
    id: string
    quantity: number
    price: number
    productId: string
    product: {
        id: string
        name: string
        price: number
        imageUrl?: string
    }
}

export interface ProductOrder {
    id: string
    tableId: string
    totalAmount: number
    note?: string
    paymentType?: string
    status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled'
    createdAt: string
    updatedAt: string
    table: {
        id: string
        name: string
        switch: number
        type : PlayInLocation
    }
    orderItems: ProductOrderItem[]
}

export const productOrderApi = createApi({
    reducerPath: 'productOrderApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['ProductOrder'],
    endpoints: (builder) => ({
        // Get today's pending orders
        getTodayPendingOrders: builder.query<ApiResponseSuccess<ProductOrder[]>, void>({
            query: () => '/api/product-orders/today/pending',
            providesTags: ['ProductOrder'],
        }),

        // Get today's confirmed orders
        getTodayConfirmedOrders: builder.query<ApiResponseSuccess<ProductOrder[]>, void>({
            query: () => '/api/product-orders/today/confirmed',
            providesTags: ['ProductOrder'],
        }),

        // Get all product orders
        getAllProductOrders: builder.query<ApiResponseSuccess<ProductOrder[]>, void>({
            query: () => '/api/product-orders',
            providesTags: ['ProductOrder'],
        }),

        // Get product order by ID
        getProductOrderById: builder.query<ProductOrder, string>({
            query: (id) => `/api/product-orders/${id}`,
            providesTags: (result, error, id) => [{ type: 'ProductOrder', id }],
        }),

        // Update order status
        updateOrderStatus: builder.mutation<ProductOrder, { id: string; status: string }>({
            query: ({ id, status }) => ({
                url: `/api/product-orders/${id}/status`,
                method: 'PATCH',
                body: { status },
            }),
            invalidatesTags: ['ProductOrder'],
        }),

        // Create new product order
        createProductOrder: builder.mutation<ProductOrder, Partial<ProductOrder>>({
            query: (payload) => ({
                url: '/api/product-orders',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['ProductOrder'],
        }),
    }),
})

export const {
    useGetTodayPendingOrdersQuery,
    useGetTodayConfirmedOrdersQuery,
    useGetAllProductOrdersQuery,
    useGetProductOrderByIdQuery,
    useUpdateOrderStatusMutation,
    useCreateProductOrderMutation,
} = productOrderApi
