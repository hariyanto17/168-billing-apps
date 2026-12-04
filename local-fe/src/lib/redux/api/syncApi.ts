import { createApi } from '@reduxjs/toolkit/query/react'
import { localBaseQuery } from './localBaseQuery'

export interface LocalSyncStatus {
  pending: number
  acknowledged: number
  blocked: number
  lastAttemptedAt: string | null
  lastErrorCode: string | null
}

interface SuccessEnvelope<T> {
  status: 'success'
  message: string
  data: T
  meta: Record<string, never>
}

export const syncApi = createApi({
  reducerPath: 'syncApi',
  baseQuery: localBaseQuery,
  endpoints: (builder) => ({
    getSyncStatus: builder.query<LocalSyncStatus, void>({
      query: () => '/sync/status',
      transformResponse: (response: SuccessEnvelope<LocalSyncStatus>) =>
        response.data,
    }),
  }),
})

export const { useGetSyncStatusQuery } = syncApi
