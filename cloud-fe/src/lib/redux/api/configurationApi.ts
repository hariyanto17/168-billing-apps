import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { CLOUD_API_BASE_URL } from './baseUrl'
import { BillingConfiguration, ConfigurationRelease } from '@shared-types/sync'

interface SuccessEnvelope<T> {
  status: 'success'
  message: string
  data: T
  meta: Record<string, never>
}

const api = createApi({
  reducerPath: 'configurationApi',
  baseQuery: fetchBaseQuery({
    baseUrl: CLOUD_API_BASE_URL,
    credentials: 'include',
  }),
  tagTypes: ['ConfigurationRelease'],
  endpoints: (builder) => ({
    getMaxTableCount: builder.query<number, void>({
      query: () => '/configuration/table-limit',
      transformResponse: (
        response: SuccessEnvelope<{ maxTableCount: number }>
      ) => response.data.maxTableCount,
    }),
    getLatestConfiguration: builder.query<
      ConfigurationRelease<BillingConfiguration> | null,
      string
    >({
      query: (branchId) =>
        `/configuration/releases/latest?branchId=${encodeURIComponent(branchId)}`,
      transformResponse: (
        response: SuccessEnvelope<{
          release: ConfigurationRelease<BillingConfiguration> | null
        }>
      ) => response.data.release,
      providesTags: (_result, _error, branchId) => [
        { type: 'ConfigurationRelease', id: branchId },
      ],
    }),
    publishConfiguration: builder.mutation<
      ConfigurationRelease<BillingConfiguration>,
      { branchId: string; configuration: BillingConfiguration }
    >({
      query: ({ branchId, configuration }) => ({
        url: '/configuration/releases',
        method: 'POST',
        body: { branchId, configuration },
      }),
      transformResponse: (
        response: SuccessEnvelope<ConfigurationRelease<BillingConfiguration>>
      ) => response.data,
      invalidatesTags: (_result, _error, { branchId }) => [
        { type: 'ConfigurationRelease', id: branchId },
      ],
    }),
  }),
})

export const configurationApi = api
export const {
  useGetMaxTableCountQuery,
  useGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} = api
