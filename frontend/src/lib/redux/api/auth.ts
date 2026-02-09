import { UserDocs } from '@/utils/interface'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP1_BASE_URL =
  process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://192.168.1.57:3001'

interface LoginRequest {
  email: string
  password: string
}

interface LoginResponse extends UserDocs { }

interface RegisterRequest {
  id: string
  name: string
  email: string
  password: string
}

interface RegisterResponse {
  message: string
}

export const authApi = createApi({
  reducerPath: 'auth',
  baseQuery: fetchBaseQuery({
    baseUrl: `${VIP1_BASE_URL}/api`,
  }),
  endpoints: (builder) => ({
    login: builder.mutation<LoginResponse, LoginRequest>({
      query: (payload) => ({
        url: '/auth/login',
        method: 'POST',
        body: payload,
      }),
    }),
    register: builder.mutation<RegisterResponse, RegisterRequest>({
      query: (payload) => ({
        url: '/auth/register',
        method: 'POST',
        body: payload,
      }),
    }),
  }),
})
export const { useLoginMutation, useRegisterMutation } = authApi
