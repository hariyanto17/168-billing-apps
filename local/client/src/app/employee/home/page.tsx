'use client'

import RelayCard from '@/components/relayCard'
import useSocket from '@/hooks/useSocket'
import { useGetPromosQuery } from '@/lib/redux/api/promoApi'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'
import { RootState } from '@/lib/redux/store'
import { useMemo } from 'react'
import { useSelector } from 'react-redux'

const Home = () => {
  const { currentUser } = useSelector((state: RootState) => state.user)
  // RTK Query hooks for fetching data
  const {
    data: tablesData,
    isLoading: loadingTables,
    isError: tablesError,
  } = useGetTablesQuery()
  const {
    data: promosData,
    isLoading: loadingPromos,
    isError: promosError,
  } = useGetPromosQuery()

  const { socket, isSocketConnected, reconnectAttempt } = useSocket(
    import.meta.env.VITE_SOCKET_URL || window.location.origin,
    Boolean(currentUser)
  )

  // Connection status display based on filter type
  const currentSocketData = useMemo(() => {
    const baseData = {
      socket,
      isConnected: isSocketConnected,
      reconnectAttempt,
    }

    return baseData
  }, [socket, isSocketConnected, reconnectAttempt])

  const tables = useMemo(() => tablesData?.data || [], [tablesData])

  if (loadingTables || loadingPromos) {
    return (
      <div className="container mx-auto py-2 text-center text-white">
        Memuat data meja...
      </div>
    )
  }

  if (tablesError || promosError || !tablesData || !promosData) {
    return (
      <div className="container mx-auto py-2 text-center text-red-300">
        Gagal memuat konfigurasi meja lokal. Periksa sesi dan backend Local.
      </div>
    )
  }

  if (!currentUser) {
    return (
      <div className="container mx-auto py-2 text-center text-red-300">
        Sesi pengguna tidak ditemukan. Silakan masuk kembali.
      </div>
    )
  }

  const promos = promosData.data

  return (
    <div className="container mx-auto py-2">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-accent-silver text-xl font-bold">
          Alvaro Billiard
        </h1>
        <div className="flex items-center gap-3">
          <h1 className="text-accent-silver text-xl font-bold">
            Hallo: {currentUser.name}
          </h1>
          <span
            aria-label={`Komputer Local ${currentSocketData.isConnected ? 'online' : 'offline'}`}
            className={`h-3 w-3 rounded-full ${
              currentSocketData.isConnected ? 'bg-green-500' : 'bg-red-500'
            }`}
            role="status"
            title={`Komputer Local ${currentSocketData.isConnected ? 'online' : 'offline'}`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tables.map((table) => (
          <RelayCard
            key={table.id}
            tableData={table}
            socket={currentSocketData.socket}
            isConnected={currentSocketData.isConnected}
            promos={promos}
            allTables={tablesData.data}
          />
        ))}
      </div>
    </div>
  )
}

export default Home
