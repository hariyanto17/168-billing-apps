import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { CLOUD_API_BASE_URL } from './baseUrl'

// Types
export interface Product {
    id: string
    name: string
    description?: string | null
    price: number
    imageUrl?: string | null
    categoryId: string
    isAvailable: boolean
    stockOnHand: number
    priceRevision: number
    createdAt: string
    updatedAt: string
    category?: ProductCategory
}

export interface ProductCategory {
    id: string
    name: string
    description?: string | null
    isActive: boolean
    createdAt: string
    updatedAt: string
}

export interface CreateProductPayload {
    name: string
    description?: string | null
    price: number
    imageUrl?: string
    categoryId: string
    isAvailable?: boolean
    initialStock?: number
}

export interface UpdateProductPayload {
    name?: string
    description?: string
    price?: number
    imageUrl?: string
    categoryId?: string
    isAvailable?: boolean
    priceChangeReason?: string
}

export interface CreateCategoryPayload {
    name: string
    description?: string
}

export interface UpdateCategoryPayload {
    name?: string
    description?: string
    isActive?: boolean
}

interface ApiResponse<T> {
    success: boolean
    data: T
    message?: string
}

export interface ProductPriceHistory {
    id: string
    previousPrice: number | null
    newPrice: number
    actorGlobalId: string | null
    actorName: string
    reason: string | null
    changedAt: string
}

export interface ProductStockHistory {
    id: string
    quantityDelta: number
    movementType: string
    actorGlobalId: string | null
    actorName: string
    note: string | null
    occurredAt: string
}

// Product API
export const productApi = createApi({
    reducerPath: 'productApi',
    baseQuery: fetchBaseQuery({ baseUrl: CLOUD_API_BASE_URL, credentials: 'include' }),
    tagTypes: ['Product', 'ProductPriceHistory', 'ProductStockHistory'],
    endpoints: (builder) => ({
        // Get all products
        getProducts: builder.query<ApiResponse<Product[]>, void>({
            query: () => '/products',
            providesTags: ['Product'],
        }),

        // Get products by category
        getProductsByCategory: builder.query<ApiResponse<Product[]>, string>({
            query: (categoryId) => `/products?categoryId=${categoryId}`,
            providesTags: ['Product'],
        }),

        // Get single product
        getProduct: builder.query<ApiResponse<Product>, string>({
            query: (id) => `/products/${id}`,
            providesTags: (result, error, id) => [{ type: 'Product', id }],
        }),

        // Create product
        createProduct: builder.mutation<ApiResponse<Product>, CreateProductPayload>({
            query: (payload) => ({
                url: '/products',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['Product'],
        }),

        // Update product
        updateProduct: builder.mutation<ApiResponse<Product>, { id: string; data: UpdateProductPayload }>({
            query: ({ id, data }) => ({
                url: `/products/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [{ type: 'Product', id }, 'Product'],
        }),

        // Delete product
        deleteProduct: builder.mutation<ApiResponse<null>, string>({
            query: (id) => ({
                url: `/products/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['Product'],
        }),
        adjustProductStock: builder.mutation<
            ApiResponse<{ stockOnHand: number }>,
            { id: string; quantityDelta: number; note: string }
        >({
            query: ({ id, ...body }) => ({
                url: `/products/${id}/stock-adjustments`,
                method: 'POST',
                body,
            }),
            invalidatesTags: (result, error, { id }) => [
                'Product',
                { type: 'ProductStockHistory', id },
            ],
        }),
        getProductPriceHistory: builder.query<ApiResponse<ProductPriceHistory[]>, string>({
            query: (id) => `/products/${id}/price-history`,
            providesTags: (result, error, id) => [{ type: 'ProductPriceHistory', id }],
        }),
        getProductStockHistory: builder.query<ApiResponse<ProductStockHistory[]>, string>({
            query: (id) => `/products/${id}/stock-history`,
            providesTags: (result, error, id) => [{ type: 'ProductStockHistory', id }],
        }),
    }),
})

// Product Category API
export const productCategoryApi = createApi({
    reducerPath: 'productCategoryApi',
    baseQuery: fetchBaseQuery({ baseUrl: CLOUD_API_BASE_URL, credentials: 'include' }),
    tagTypes: ['ProductCategory'],
    endpoints: (builder) => ({
        // Get all categories
        getCategories: builder.query<ApiResponse<ProductCategory[]>, void>({
            query: () => '/product-categories',
            providesTags: ['ProductCategory'],
        }),

        // Get single category
        getCategory: builder.query<ApiResponse<ProductCategory>, string>({
            query: (id) => `/product-categories/${id}`,
            providesTags: (result, error, id) => [{ type: 'ProductCategory', id }],
        }),

        // Create category
        createCategory: builder.mutation<ApiResponse<ProductCategory>, CreateCategoryPayload>({
            query: (payload) => ({
                url: '/product-categories',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['ProductCategory'],
        }),

        // Update category
        updateCategory: builder.mutation<ApiResponse<ProductCategory>, { id: string; data: UpdateCategoryPayload }>({
            query: ({ id, data }) => ({
                url: `/product-categories/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [{ type: 'ProductCategory', id }, 'ProductCategory'],
        }),

        // Delete category
        deleteCategory: builder.mutation<ApiResponse<null>, string>({
            query: (id) => ({
                url: `/product-categories/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['ProductCategory'],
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
    useAdjustProductStockMutation,
    useGetProductPriceHistoryQuery,
    useGetProductStockHistoryQuery,
} = productApi

export const {
    useGetCategoriesQuery,
    useGetCategoryQuery,
    useCreateCategoryMutation,
    useUpdateCategoryMutation,
    useDeleteCategoryMutation,
} = productCategoryApi
