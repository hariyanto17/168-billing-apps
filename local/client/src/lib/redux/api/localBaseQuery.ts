import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export const localBaseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL || '/api',
  credentials: 'include',
})
