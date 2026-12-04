import { ApiResponseSuccess } from '@/utils/interface'
import { createApi } from '@reduxjs/toolkit/query/react'
import { Promo } from '@shared-types/index';
import { localBaseQuery } from './localBaseQuery'

export const promoApi = createApi({
    reducerPath: 'promoApi',
    baseQuery: localBaseQuery,
    tagTypes: ['Promo'],
    endpoints: (builder) => ({
        getPromos: builder.query<ApiResponseSuccess<Promo[]>, void>({
            query: () => '/promos',
            providesTags: ['Promo'],
        }),
    })
})

export const { useGetPromosQuery } = promoApi