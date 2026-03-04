import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { ApiResponseSuccess, Table } from '@shared-types/index';

const VIP_BASE_URL =
  process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'

export const tablesApi = createApi({
  reducerPath: 'tables  Api',
  baseQuery: fetchBaseQuery({
    baseUrl: VIP_BASE_URL,
  }),
  tagTypes: ['Table', 'Reservation', 'PricingTier'],
  endpoints: (builder) => ({
    // Tables
    getTables: builder.query<ApiResponseSuccess<Table[]>, void>({
      query: () => '/api/tables',
      providesTags: ['Table'],
    }),

    // Table Mutations
    upsertTable: builder.mutation<Table, Partial<Table>>({
      query: (payload) => ({
        url: '/api/tables',
        method: 'POST',
        body: payload,
      }),
      invalidatesTags: ['Table'],
    }),

    updateTable: builder.mutation<Table, { id: string; data: Partial<Table> }>({
      query: ({ id, data }) => ({
        url: `/api/tables/${id}`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'Table', id }, 'Table'],
    }),

    deleteTable: builder.mutation<void, string>({
      query: (id) => ({
        url: `/api/tables/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Table'],
    }),
  }),
})

export const {
  useGetTablesQuery,
  useUpsertTableMutation,
  useUpdateTableMutation,
  useDeleteTableMutation,

} = tablesApi
