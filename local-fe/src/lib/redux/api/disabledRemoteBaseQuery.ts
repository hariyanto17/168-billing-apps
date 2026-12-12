import type { BaseQueryFn } from '@reduxjs/toolkit/query'

export const disabledRemoteBaseQuery: BaseQueryFn<
  unknown,
  unknown,
  { message: string }
> = async () => ({
  error: { message: 'Remote API integrations are disabled for this application.' },
})
