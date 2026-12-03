'use client'

import ConnectionStatus from '@/components/ConnectionStatus'
import RelayCard from '@/components/relayCard'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import useSocket from '@/hooks/useSocket'
import { useGetPromosQuery } from '@/lib/redux/api/promoApi'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'
import { RootState } from '@/lib/redux/store'
import { PlayInLocation, Promo, Table } from '@shared-types/index'
import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

const Home = () => {
  const [filterType, setFilterType] = useState<PlayInLocation>('vip2')

  const { currentUser } = useSelector((state: RootState) => state.user)
  const { showWarningAlert } = useAppDispatch()

  // RTK Query hooks for fetching data
  const { data: tablesData, isLoading: loadingTables } = useGetTablesQuery()
  const { data: promosData, isLoading: loadingPromos } = useGetPromosQuery()

  // WebSocket connection for VIP-2 (also used for VIP-1)
  const { socket, isSocketConnected, reconnectAttempt } = useSocket(
    process.env.NEXT_PUBLIC_SOCKET_VIP2_URL
  )

  // Connection status display based on filter type
  const currentSocketData = useMemo(() => {
    const baseData = {
      socket,
      isConnected: isSocketConnected,
      reconnectAttempt,
    }

    return baseData

  }, [filterType, socket, isSocketConnected, reconnectAttempt])

  const handleRefreshData = () => {
    if (currentSocketData.socket && currentSocketData.isConnected) {
      currentSocketData.socket.emit('request_initial_state')
    } else {
      showWarningAlert('Koneksi ke server terputus.')
    }
  }

  const filteredTables = useMemo(() => {
    const data = tablesData?.data || []
    return data.filter((table) => table.type === filterType) || []
  }, [tablesData, filterType])

  if (loadingTables || loadingPromos) {
    return (
      <div className="container mx-auto py-2 text-center text-white">
        Memuat data meja...
      </div>
    )
  }

  return (
    <div className="container mx-auto py-2">
      {/* Connection Status Indicator */}
      <ConnectionStatus
        isConnected={currentSocketData.isConnected}
        reconnectAttempt={currentSocketData.reconnectAttempt}
      />
      <div className="flex justify-between">
        <h1 className="text-accent-silver mb-8 text-center text-xl font-bold">
          Daftar Meja Biliar
        </h1>
        <h1 className="text-accent-silver mb-8 text-center text-xl font-bold">
          Hallo: {currentUser.name}
        </h1>
      </div>


      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredTables.map((table) => (
          <RelayCard
            key={table.id}
            tableData={table as Table}
            socket={currentSocketData.socket}
            isConnected={currentSocketData.isConnected}
            promos={promosData.data as Promo[]}
            allTables={tablesData?.data as Table[]}
          />
        ))}
      </div>
    </div>
  )
}

export default Home
