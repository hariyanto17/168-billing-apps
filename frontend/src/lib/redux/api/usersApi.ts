import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
  process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://192.168.1.57:1168'

export interface User {
  id: string
  uid: string
  email: string
  name: string
  role: 'admin' | 'employee'
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export const usersApi = createApi({
  reducerPath: 'usersApi',
  baseQuery: fetchBaseQuery({
    baseUrl: VIP_BASE_URL,
  }),
  endpoints: (builder) => ({
    // Verify user by uid
    verifyUser: builder.query<User, string>({
      query: (uid) => `/api/users/${uid}/verify`,
    }),
  }),
})

export const { useVerifyUserQuery, useLazyVerifyUserQuery } = usersApi
