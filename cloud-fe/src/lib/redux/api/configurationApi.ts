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
      string | void
    >({
      query: () => '/configuration/releases/latest',
      transformResponse: (
        response: SuccessEnvelope<{
          release: ConfigurationRelease<BillingConfiguration> | null
        }>
      ) => response.data.release,
      providesTags: () => [
        { type: 'ConfigurationRelease', id: 'installation' },
      ],
    }),
    publishConfiguration: builder.mutation<
      ConfigurationRelease<BillingConfiguration>,
      { branchId?: string; configuration: BillingConfiguration } | BillingConfiguration
    >({
      query: (input) => ({
        url: '/configuration/releases',
        method: 'POST',
        body: {
          configuration:
            'configuration' in input ? input.configuration : input,
        },
      }),
      transformResponse: (
        response: SuccessEnvelope<ConfigurationRelease<BillingConfiguration>>
      ) => response.data,
      invalidatesTags: () => [
        { type: 'ConfigurationRelease', id: 'installation' },
      ],
    }),
  }),
})

export const configurationApi = api
export const {
  useGetMaxTableCountQuery,
  useGetLatestConfigurationQuery,
  useLazyGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} = api
