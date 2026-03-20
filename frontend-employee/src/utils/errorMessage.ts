export const errorMessage = (error: unknown) => {

  if (
    typeof error === 'object' &&
    error !== null &&
    'data' in error &&
    typeof (error as any).data === 'object' &&
    (error as any).data !== null &&
    'message' in (error as any).data &&
    typeof (error as any).data.message === 'string'
  ) {
    return (error as any).data.message
  }

  if (typeof error === 'string') {
    return error
  }
  if (error instanceof Error) {
    return error.message
  }
  return { title: 'terjadi kesalahan', message: 'Coba check Lan isolation di ip 192.168.1.1, pastikan LAN isolation dimatikan' }
}
