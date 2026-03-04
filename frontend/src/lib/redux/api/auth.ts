import { ApiResponseSuccess } from '@/utils/interface'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP1_BASE_URL =
  process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'

interface LoginRequest {
  email: string
  password: string
}

interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'employee';
    isActive: boolean;
  };
};


interface RegisterRequest {
  name: string
  email: string
  password: string
  role?: 'admin' | 'employee'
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
    login: builder.mutation<ApiResponseSuccess<LoginResponse>, LoginRequest>({
      query: (payload) => ({
        url: '/auth/login',
        method: 'POST',
        body: payload,
      }),
    }),
    register: builder.mutation<ApiResponseSuccess<RegisterResponse>, RegisterRequest>({
      query: (payload) => ({
        url: '/auth/register',
        method: 'POST',
        body: payload,
      }),
    }),
  }),
})
export const { useLoginMutation, useRegisterMutation } = authApi
