import { ApiResponseSuccess } from '@/utils/interface'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://localhost:3001'


export interface Promo {
    id: string
    name: string
    totalHour: number
    price: number
    createdAt: string
    updatedAt: string
}

export const promoApi = createApi({
    reducerPath: 'promoApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['Promo'],
    endpoints: (builder) => ({
        // Promos
        getPromos: builder.query<ApiResponseSuccess<Promo[]>, void>({
            query: () => '/api/promos',
            providesTags: ['Promo'],
        }),
        updatePromo: builder.mutation<Promo, { id: string; data: Partial<Promo> }>({
            query: ({ id, data }) => ({
                url: `/api/promos/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [{ type: 'Promo', id }, 'Promo'],
        }),

        // Promo Mutations
        upsertPromo: builder.mutation<Promo, Partial<Promo>>({
            query: (payload) => ({
                url: '/api/promos',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['Promo'],
        }),
        deletePromo: builder.mutation<void, string>({
            query: (id) => ({
                url: `/api/promos/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['Promo'],
        }),
    })
})

export const {
    useGetPromosQuery,
    useUpsertPromoMutation,
    useUpdatePromoMutation,
    useDeletePromoMutation,
} = promoApi