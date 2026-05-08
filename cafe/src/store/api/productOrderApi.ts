import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { VIP1_BASE_URL } from '../../constant'
import { ApiResponseSuccess, PlayInLocation } from '../../utils/interface'


// Types for Product Order
export interface ProductOrderItem {
    id: string
    quantity: number
    price: number
    status: 'pending' | 'preparing' | 'ready' | 'completed'
    productId: string
    product: {
        id: string
        name: string
        price: number
        imageUrl?: string
    }
}

export interface KitchenGroupItem {
    id: string
    quantity: number
    price: number
    status: 'pending' | 'preparing' | 'ready' | 'completed'
    product: {
        name: string
    }
}

export interface KitchenGroup {
    kitchenId: string
    kitchenName: string
    status: 'pending' | 'preparing' | 'ready' | 'completed'
    items: KitchenGroupItem[]
}

export interface ProductOrder {
    id: string
    tableId: string
    tableName?: string
    customerName?: string
    totalAmount: number
    note?: string
    paymentType?: string
    status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
    syncStatus: boolean
    createdAt: string
    updatedAt: string
    KitchenName?: string
    table?: {
        id: string
        name: string
        switch: number
        type : PlayInLocation
    }
    orderItems?: ProductOrderItem[]
    kitchenGroups?: KitchenGroup[]
}

export const productOrderApi = createApi({
    reducerPath: 'productOrderApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP1_BASE_URL,
    }),
    tagTypes: ['ProductOrder'],
    endpoints: (builder) => ({
        // Get today's pending orders
        getTodayPendingOrders: builder.query<ApiResponseSuccess<ProductOrder[]>, void>({
            query: () => '/api/product-orders/today/pending',
            providesTags: ['ProductOrder'],
        }),

        // Get today's orders by status (for KDS)
        getTodayOrdersByStatus: builder.query<ApiResponseSuccess<ProductOrder[]>, string>({
            query: (status) => `/api/product-orders/today/${status}`,
            providesTags: ['ProductOrder'],
        }),

        // Get all product orders
        getAllProductOrders: builder.query<ApiResponseSuccess<ProductOrder[]>, void>({
            query: () => '/api/product-orders',
            providesTags: ['ProductOrder'],
        }),

        // Get orders by status
        getOrdersByStatus: builder.query<ApiResponseSuccess<ProductOrder[]>, string>({
            query: (status) => `/api/product-orders/orders?status=${status}`,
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

        // Update kitchen status (per kitchen)
        updateKitchenStatus: builder.mutation<ProductOrder, { orderId: string; kitchenId: string; status: string }>({
            query: ({ orderId, kitchenId, status }) => ({
                url: `/api/product-orders/${orderId}/kitchen/${kitchenId}/status`,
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

        // Sync product order (update syncStatus to true)
        syncProductOrder: builder.mutation<ApiResponseSuccess<ProductOrder>, string>({
            query: (id) => ({
                url: `/api/product-orders/${id}/syncStatus`,
                method: 'PATCH',
                body: { syncStatus: true },
            }),
            invalidatesTags: ['ProductOrder'],
        }),
    }),
})

export const {
    useGetTodayPendingOrdersQuery,
    useGetTodayOrdersByStatusQuery,
    useGetAllProductOrdersQuery,
    useGetOrdersByStatusQuery,
    useGetProductOrderByIdQuery,
    useUpdateOrderStatusMutation,
    useUpdateKitchenStatusMutation,
    useCreateProductOrderMutation,
    useSyncProductOrderMutation,
} = productOrderApi
