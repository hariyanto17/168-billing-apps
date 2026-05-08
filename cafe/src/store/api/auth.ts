import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { ApiResponseSuccess } from '../../utils/interface';
import { VIP1_BASE_URL } from '../../constant';



interface LoginRequest {
  email: string
  password: string
  fcmToken?: string
}

interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'employee' | 'cashierCafe'
    isActive: boolean;
  };
};


interface RegisterRequest {
  name: string
  email: string
  password: string
  role?: 'waitersCafe' | 'cashierCafe'
  fcmToken: string
  isActive?: boolean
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
