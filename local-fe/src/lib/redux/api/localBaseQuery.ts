import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export const localBaseQuery = fetchBaseQuery({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api',
  credentials: 'include',
})
