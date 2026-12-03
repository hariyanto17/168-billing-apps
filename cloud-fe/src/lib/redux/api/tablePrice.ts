import { createApi } from '@reduxjs/toolkit/query/react'
import { disabledRemoteBaseQuery } from './disabledRemoteBaseQuery'


export const tablePriceApi = createApi({
    reducerPath: 'tablePriceApi',
    baseQuery: disabledRemoteBaseQuery,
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