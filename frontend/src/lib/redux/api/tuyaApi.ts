import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

interface TuyaCommand {
  code: string
  value: boolean | string | number
}

interface TuyaCommandRequest {
  deviceId: string
  commands: TuyaCommand[]
}

interface TuyaCommandResponse {
  result: any
  error?: string
}

export const tuyaApi = createApi({
  reducerPath: 'tuyaApi',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api',
  }),
  endpoints: (builder) => ({
    sendTuyaCommand: builder.mutation<TuyaCommandResponse, TuyaCommandRequest>({
      query: (payload) => ({
        url: '/tuya',
        method: 'POST',
        body: payload,
      }),
    }),
  }),
})
