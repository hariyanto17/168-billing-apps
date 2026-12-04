import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import {
  BillingConfiguration,
  ConfigurationRelease,
} from '@shared-types/sync'

interface SuccessEnvelope<T> {
  status: 'success'
  message: string
  data: T
  meta: Record<string, never>
}

const api = createApi({
  reducerPath: 'configurationApi',
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4040/api',
    credentials: 'include',
  }),
  tagTypes: ['ConfigurationRelease'],
  endpoints: (builder) => ({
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
  useGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} = api
