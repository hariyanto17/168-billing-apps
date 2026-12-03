import type { BaseQueryFn } from '@reduxjs/toolkit/query'

export const disabledRemoteBaseQuery: BaseQueryFn<
  unknown,
  unknown,
  { message: string }
> = async () => ({
  error: { message: 'VIP-1 and PS API integrations have been removed.' },
})
