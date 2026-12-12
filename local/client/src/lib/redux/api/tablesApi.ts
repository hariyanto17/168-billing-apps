import { createApi } from '@reduxjs/toolkit/query/react'
import { ApiResponseSuccess, Table } from '@shared-types/index';
import { localBaseQuery } from './localBaseQuery'

export const tablesApi = createApi({
  reducerPath: 'tables  Api',
  baseQuery: localBaseQuery,
  tagTypes: ['Table'],
  endpoints: (builder) => ({
    getTables: builder.query<ApiResponseSuccess<Table[]>, void>({
      query: () => '/tables',
      providesTags: ['Table'],
    }),
  }),
})

export const { useGetTablesQuery } = tablesApi
