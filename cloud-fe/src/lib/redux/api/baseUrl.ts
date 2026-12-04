const configuredApiUrl =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4040'
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, '')

export const CLOUD_API_BASE_URL = normalizedApiUrl.endsWith('/api')
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`
