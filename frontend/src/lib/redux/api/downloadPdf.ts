import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export const downloadPdf = createApi({
  reducerPath: 'downloadPdf',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api',
  }),
  endpoints: (builder) => ({
    downloadPdf: builder.mutation({
      query: (payload) => ({
        url: '/downloadPdf',
        method: 'POST',
        body: payload,
      }),
    }),
  }),
})
