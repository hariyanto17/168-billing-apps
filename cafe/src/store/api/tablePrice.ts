import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { VIP1_BASE_URL } from '../../constant';



export const tablePriceApi = createApi({
    reducerPath: 'tablePriceApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP1_BASE_URL,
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