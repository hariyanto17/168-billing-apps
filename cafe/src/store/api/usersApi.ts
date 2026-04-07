import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { VIP1_BASE_URL } from '../../constant'

export interface User {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'employee' | 'cashierCafe';
    fcmToken?: string
    isActive: boolean;
}

export interface UpsertUserRequest {
  uid: string
  email: string
  name: string
  role: 'admin' | 'employee'
}

export const usersApi = createApi({
  reducerPath: 'usersApi',
  baseQuery: fetchBaseQuery({
    baseUrl: VIP1_BASE_URL,
  }),
  tagTypes: ['User'],
  endpoints: (builder) => ({
    // Verify user by uid
    verifyUser: builder.query<User, string>({
      query: (uid) => `/api/users/${uid}/verify`,
    }),

    // Get all users
    getAllUsers: builder.query<User[], void>({
      query: () => '/api/users',
      providesTags: ['User'],
    }),

    // Upsert user (create or update)
    upsertUser: builder.mutation<User, UpsertUserRequest>({
      query: (payload) => ({
        url: `/api/users/${payload.uid}`,
        method: 'PATCH',
        body: payload,
      }),
      invalidatesTags: ['User'],
    }),
  }),
})

export const {
  useVerifyUserQuery,
  useLazyVerifyUserQuery,
  useGetAllUsersQuery,
  useUpsertUserMutation,
} = usersApi
