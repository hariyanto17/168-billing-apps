import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'

// Types
export interface Product {
    id: string
    name: string
    description?: string
    price: number
    imageUrl?: string
    categoryId: string
    isAvailable: boolean
    createdAt: string
    updatedAt: string
    category?: ProductCategory
}

export interface ProductCategory {
    id: string
    name: string
    description?: string
    createdAt: string
    updatedAt: string
}

export interface CreateProductPayload {
    name: string
    description?: string
    price: number
    imageUrl?: string
    categoryId: string
    isAvailable?: boolean
}

export interface UpdateProductPayload {
    name?: string
    description?: string
    price?: number
    imageUrl?: string
    categoryId?: string
    isAvailable?: boolean
}

export interface CreateCategoryPayload {
    name: string
    description?: string
}

export interface UpdateCategoryPayload {
    name?: string
    description?: string
}

interface ApiResponse<T> {
    success: boolean
    data: T
    message?: string
}

// Product API
export const productApi = createApi({
    reducerPath: 'productApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['Product'],
    endpoints: (builder) => ({
        // Get all products
        getProducts: builder.query<ApiResponse<Product[]>, void>({
            query: () => '/api/products',
            providesTags: ['Product'],
        }),

        // Get products by category
        getProductsByCategory: builder.query<ApiResponse<Product[]>, string>({
            query: (categoryId) => `/api/products?categoryId=${categoryId}`,
            providesTags: ['Product'],
        }),

        // Get single product
        getProduct: builder.query<Product, string>({
            query: (id) => `/api/products/${id}`,
            providesTags: (result, error, id) => [{ type: 'Product', id }],
        }),

        // Create product
        createProduct: builder.mutation<Product, CreateProductPayload>({
            query: (payload) => ({
                url: '/api/products',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['Product'],
        }),

        // Update product
        updateProduct: builder.mutation<Product, { id: string; data: UpdateProductPayload }>({
            query: ({ id, data }) => ({
                url: `/api/products/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [{ type: 'Product', id }, 'Product'],
        }),

        // Delete product
        deleteProduct: builder.mutation<void, string>({
            query: (id) => ({
                url: `/api/products/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['Product'],
        }),
    }),
})

// Product Category API
export const productCategoryApi = createApi({
    reducerPath: 'productCategoryApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['ProductCategory'],
    endpoints: (builder) => ({
        // Get all categories
        getCategories: builder.query<ApiResponse<ProductCategory[]>, void>({
            query: () => '/api/product-categories',
            providesTags: ['ProductCategory'],
        }),

        // Get single category
        getCategory: builder.query<ProductCategory, string>({
            query: (id) => `/api/product-categories/${id}`,
            providesTags: (result, error, id) => [{ type: 'ProductCategory', id }],
        }),

        // Create category
        createCategory: builder.mutation<ProductCategory, CreateCategoryPayload>({
            query: (payload) => ({
                url: '/api/product-categories',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['ProductCategory'],
        }),

        // Update category
        updateCategory: builder.mutation<ProductCategory, { id: string; data: UpdateCategoryPayload }>({
            query: ({ id, data }) => ({
                url: `/api/product-categories/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [{ type: 'ProductCategory', id }, 'ProductCategory'],
        }),

        // Delete category
        deleteCategory: builder.mutation<void, string>({
            query: (id) => ({
                url: `/api/product-categories/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['ProductCategory'],
        }),
    }),
})

// Product Order API
export interface OrderItem {
    productId: string
    quantity: number
    price: number
}

export interface CreateOrderPayload {
    tableId: string
    note?: string
    items: OrderItem[]
}

export interface ProductOrder {
    id: string
    tableId: string
    totalAmount: number
    status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled'
    note?: string
    createdAt: string
    updatedAt: string
    table?: {
        id: string
        name: string
    }
    orderItems?: {
        id: string
        productId: string
        quantity: number
        price: number
        product?: Product
    }[]
}

export const productOrderApi = createApi({
    reducerPath: 'productOrderApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['Product', 'ProductCategory', 'ProductOrder'],
    endpoints: (builder) => ({
        getOrderProducts: builder.query<ApiResponse<Product[]>, void>({
            query: () => '/api/product-orders/products',
            providesTags: ['Product'],
        }),

        getOrderProductCategories: builder.query<ApiResponse<ProductCategory[]>, void>({
            query: () => '/api/product-orders/products/categories',
            providesTags: ['ProductCategory'],
        }),

        // Create order
        createOrder: builder.mutation<ProductOrder, CreateOrderPayload>({
            query: (payload) => ({
                url: '/api/product-orders',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['ProductOrder'],
        }),

        // Get orders by table
        getOrdersByTable: builder.query<ApiResponse<ProductOrder[]>, string>({
            query: (tableId) => `/api/product-orders/table/${tableId}`,
            providesTags: ['ProductOrder'],
        }),
    }),
})

// Export hooks
export const {
    useGetProductsQuery,
    useGetProductsByCategoryQuery,
    useGetProductQuery,
    useCreateProductMutation,
    useUpdateProductMutation,
    useDeleteProductMutation,
} = productApi

export const {
    useGetCategoriesQuery,
    useGetCategoryQuery,
    useCreateCategoryMutation,
    useUpdateCategoryMutation,
    useDeleteCategoryMutation,
} = productCategoryApi

export const {
    useGetOrderProductsQuery,
    useGetOrderProductCategoriesQuery,
    useCreateOrderMutation,
    useGetOrdersByTableQuery,
} = productOrderApi
