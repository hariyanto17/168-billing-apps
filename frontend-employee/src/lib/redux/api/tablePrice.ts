import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'


export const tablePriceApi = createApi({
    reducerPath: 'tablePriceApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['TablePrice'],
    endpoints: (builder) => ({
        createTablePrice: builder.mutation<void, { tableId: string; pricingTierId: string }>({
            query: ({ tableId, pricingTierId }) => ({
                url: `/api/table-prices`,
                method: 'POST',
                body: { tableId, pricingTierId },
            }),
            invalidatesTags: ['TablePrice'],
        }),

    }),
})

export const {
    useCreateTablePriceMutation,
} = tablePriceApi