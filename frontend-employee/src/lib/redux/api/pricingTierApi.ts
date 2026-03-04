import { ApiResponseSuccess } from '@/utils/interface'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'

export interface PricingTier {
    id: string
    name: string
    fromHour: number
    toHour: number
    price: number
    tableIds?: string[]
}

export type CreateNewPricingTierRequest = Omit<PricingTier, 'tableIds' | 'id'>

export const pricingTierApi = createApi({
    reducerPath: 'pricingTierApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['PricingTier'],
    endpoints: (builder) => ({
        getPricingTiers: builder.query<ApiResponseSuccess<PricingTier[]>, void>({
            query: () => '/api/pricing-tiers',
            providesTags: ['PricingTier'],
        }),
        createPriceTier: builder.mutation<void, CreateNewPricingTierRequest>({
            query: (payload) => ({
                url: '/api/pricing-tiers',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['PricingTier'],
        }),
        deletePricingTier: builder.mutation<void, string>({
            query: (id) => ({
                url: `/api/pricing-tiers/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['PricingTier'],
        }),

        updatePricingTier: builder.mutation<
            void,
            { id: string; data: Partial<PricingTier> }
        >({
            query: ({ id, data }) => ({
                url: `/api/pricing-tiers/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: ['PricingTier'],
        }),
    }),
})

export const {
    useCreatePriceTierMutation,
    useGetPricingTiersQuery,
    useDeletePricingTierMutation,
    useUpdatePricingTierMutation,
} = pricingTierApi
