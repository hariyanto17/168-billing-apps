import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export interface CloudAuthUser {
  id: string
  globalUserId: string | null
  organizationId: string | null
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
}

interface SuccessEnvelope<T> {
  status: 'success'
  message: string
  data: T
  meta: Record<string, never>
}

export const authApi = createApi({
  reducerPath: 'auth',
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4040/api',
    credentials: 'include',
  }),
  endpoints: (builder) => ({
    login: builder.mutation<
      SuccessEnvelope<{ user: CloudAuthUser }>,
      { email: string; password: string }
    >({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    me: builder.query<{ user: CloudAuthUser }, void>({
      query: () => '/auth/me',
      transformResponse: (response: SuccessEnvelope<{ user: CloudAuthUser }>) =>
        response.data,
    }),
    logout: builder.mutation<{ loggedOut: boolean }, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
  }),
})

export const { useLoginMutation, useMeQuery, useLogoutMutation } = authApi
