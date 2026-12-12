import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { CLOUD_API_BASE_URL } from './baseUrl'

export interface Branch {
  id: string
  code: string
  name: string
  businessTimezone: string
}

export interface User {
  id: string
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
  activationStatus: 'legacy' | 'pending' | 'active'
  revision: number | string
  permissions: string[]
}

export interface UserMutationRequest {
  name: string
  email: string
  role: 'admin' | 'employee'
  permissions: string[]
  isActive: boolean
  branchIds?: string[]
}

export interface CreateUserRequest extends UserMutationRequest {
  password: string
}

interface SuccessEnvelope<T> {
  status: 'success'
  message: string
  data: T
  meta: Record<string, never>
}

export const usersApi = createApi({
  reducerPath: 'usersApi',
  baseQuery: fetchBaseQuery({
    baseUrl: CLOUD_API_BASE_URL,
    credentials: 'include',
  }),
  tagTypes: ['User', 'Branch'],
  endpoints: (builder) => ({
    getBranches: builder.query<Branch[], void>({
      query: () => '/auth/installation',
      transformResponse: (_response: SuccessEnvelope<unknown>) => [{
        id: 'singleton',
        code: 'LOCAL',
        name: 'Local Installation',
        businessTimezone: 'Asia/Jakarta',
      }],
      providesTags: ['Branch'],
    }),
    getAllUsers: builder.query<User[], void>({
      query: () => '/auth/users',
      transformResponse: (response: SuccessEnvelope<User[]>) => response.data,
      providesTags: ['User'],
    }),
    createUser: builder.mutation<
      {
        id: string
        isActive: boolean
        activationStatus: 'active'
      },
      CreateUserRequest
    >({
      query: (body) => ({ url: '/auth/users', method: 'POST', body }),
      transformResponse: (
        response: SuccessEnvelope<{
          id: string
          isActive: boolean
          activationStatus: 'active'
        }>
      ) => response.data,
      invalidatesTags: ['User'],
    }),
    updateUser: builder.mutation<
      User,
      { globalUserId: string; user: UserMutationRequest }
    >({
      query: ({ globalUserId, user }) => ({
        url: `/auth/users/${globalUserId}`,
        method: 'PATCH',
        body: user,
      }),
      transformResponse: (response: SuccessEnvelope<User>) => response.data,
      invalidatesTags: ['User'],
    }),
    resetUserPassword: builder.mutation<
      { activationToken: string; activationExpiresInMinutes: number },
      { globalUserId: string }
    >({
      query: ({ globalUserId }) => ({
        url: `/auth/users/${globalUserId}/password-reset`,
        method: 'POST',
        body: {},
      }),
      transformResponse: (
        response: SuccessEnvelope<{
          activationToken: string
          activationExpiresInMinutes: number
        }>
      ) => response.data,
    }),
    issueDeviceEnrollment: builder.mutation<
      { enrollmentCode: string; expiresAt: string; expiresInMinutes: number },
      void
    >({
      query: () => ({
        url: '/auth/devices/enrollment',
        method: 'POST',
        body: {},
      }),
      transformResponse: (
        response: SuccessEnvelope<{
          enrollmentCode: string
          expiresAt: string
          expiresInMinutes: number
        }>,
      ) => response.data,
    }),
  }),
})

export const {
  useGetBranchesQuery,
  useGetAllUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useResetUserPasswordMutation,
  useIssueDeviceEnrollmentMutation,
} = usersApi
