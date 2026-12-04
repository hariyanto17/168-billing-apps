import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export interface LocalAuthUser {
  id: string
  globalUserId: string
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
  organizationId: string
  branchId: string
  deviceId: string
  permissions: string[]
  branch: {
    id: string
    code: string
    name: string
    businessTimezone: string
  }
}

export interface AuthorizationStatus {
  lastCloudAuthorizedAt: string | null
  offlineLeaseExpiresAt: string | null
  authorizationValid: boolean
  policyVersion: number
  clockRollbackDetected: boolean
}

export interface LocalAuthResponse {
  status: 'success'
  message: string
  data: {
    user: LocalAuthUser
  }
  meta: Record<string, never>
}

const api = createApi({
  reducerPath: 'auth',
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api',
    credentials: 'include',
  }),
  endpoints: (builder) => ({
    login: builder.mutation<LocalAuthResponse, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    enrollDevice: builder.mutation<
      { status: string; data: { branchId: string; deviceId: string } },
      { enrollmentCode: string; label: string; requestId: string }
    >({
      query: (body) => ({ url: '/auth/device-enroll', method: 'POST', body }),
    }),
    activate: builder.mutation<
      { status: string; data: { activated: boolean; globalUserId: string } },
      { activationToken: string; password: string; requestId: string }
    >({
      query: (body) => ({ url: '/auth/activate', method: 'POST', body }),
    }),
    me: builder.query<
      { user: LocalAuthUser; authorization: AuthorizationStatus },
      void
    >({
      query: () => '/auth/me',
      transformResponse: (response: {
        data: { user: LocalAuthUser; authorization: AuthorizationStatus }
      }) => response.data,
    }),
    changePassword: builder.mutation<
      { changed: boolean },
      { currentPassword: string; newPassword: string }
    >({
      query: (body) => ({ url: '/auth/password', method: 'POST', body }),
    }),
    logout: builder.mutation<{ loggedOut: boolean }, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
  }),
})

export const authApi = api
export const {
  useLoginMutation,
  useEnrollDeviceMutation,
  useActivateMutation,
  useMeQuery,
  useChangePasswordMutation,
  useLogoutMutation,
} = api
