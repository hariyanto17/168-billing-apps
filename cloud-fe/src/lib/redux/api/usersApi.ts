import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { CLOUD_API_BASE_URL } from './baseUrl'

export interface Branch {
  id: string
  code: string
  name: string
  businessTimezone: string
}

export interface UserGrant {
  branchId: string
  role: 'admin' | 'employee'
  permissions: string[]
  active: boolean
}

export interface User {
  id: string
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
  activationStatus: 'legacy' | 'pending' | 'active'
  revision: number
  grants: UserGrant[]
}

export interface UserMutationRequest {
  name: string
  email: string
  role: 'admin' | 'employee'
  permissions: string[]
  branchIds: string[]
  isActive: boolean
}

export interface Device {
  id: string
  branchId: string
  branchCode: string
  branchName: string
  label: string
  status: 'pending' | 'active' | 'revoked'
  createdAt: string
  lastSeenAt: string | null
  syncNodeId: string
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
  tagTypes: ['User', 'Branch', 'Device'],
  endpoints: (builder) => ({
    getBranches: builder.query<Branch[], void>({
      query: () => '/auth/branches',
      transformResponse: (response: SuccessEnvelope<Branch[]>) => response.data,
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
        activationToken: string
        activationExpiresInMinutes: number
      },
      UserMutationRequest & { activationBranchId: string }
    >({
      query: (body) => ({ url: '/auth/users', method: 'POST', body }),
      transformResponse: (
        response: SuccessEnvelope<{
          id: string
          activationToken: string
          activationExpiresInMinutes: number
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
      { globalUserId: string; branchId: string }
    >({
      query: ({ globalUserId, branchId }) => ({
        url: `/auth/users/${globalUserId}/password-reset`,
        method: 'POST',
        body: { branchId },
      }),
      transformResponse: (
        response: SuccessEnvelope<{
          activationToken: string
          activationExpiresInMinutes: number
        }>
      ) => response.data,
    }),
    createDeviceEnrollment: builder.mutation<
      { enrollmentCode: string; expiresInMinutes: number },
      { branchId: string }
    >({
      query: (body) => ({
        url: '/auth/devices/enrollment',
        method: 'POST',
        body,
      }),
      transformResponse: (
        response: SuccessEnvelope<{
          enrollmentCode: string
          expiresInMinutes: number
        }>
      ) => response.data,
    }),
    getDevices: builder.query<Device[], void>({
      query: () => '/auth/devices',
      transformResponse: (response: SuccessEnvelope<Device[]>) => response.data,
      providesTags: ['Device'],
    }),
    revokeDevice: builder.mutation<
      { id: string; status: 'revoked' },
      { deviceId: string }
    >({
      query: ({ deviceId }) => ({
        url: `/auth/devices/${deviceId}/revoke`,
        method: 'POST',
      }),
      transformResponse: (
        response: SuccessEnvelope<{ id: string; status: 'revoked' }>
      ) => response.data,
      invalidatesTags: ['Device'],
    }),
  }),
})

export const {
  useGetBranchesQuery,
  useGetAllUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useResetUserPasswordMutation,
  useCreateDeviceEnrollmentMutation,
  useGetDevicesQuery,
  useRevokeDeviceMutation,
} = usersApi
