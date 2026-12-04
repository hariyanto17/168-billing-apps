'use client'

import ConnectionStatus from '@/components/ConnectionStatus'
import RelayCard from '@/components/relayCard'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import useSocket from '@/hooks/useSocket'
import { useGetPromosQuery } from '@/lib/redux/api/promoApi'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'
import { RootState } from '@/lib/redux/store'
import { PlayInLocation } from '@shared-types/index'
import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { useMeQuery } from '@/lib/redux/api/auth'
import { useGetSyncStatusQuery } from '@/lib/redux/api/syncApi'

const Home = () => {
  const [filterType, setFilterType] = useState<PlayInLocation>('vip2')

  const { currentUser } = useSelector((state: RootState) => state.user)
  const { showWarningAlert } = useAppDispatch()
  const { data: sessionData } = useMeQuery()
  const { data: syncStatus, isError: syncStatusError } =
    useGetSyncStatusQuery(undefined, { pollingInterval: 30000 })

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

  if (tablesError || promosError || !tablesData || !promosData) {
    return (
      <div className="container mx-auto py-2 text-center text-red-300">
        Gagal memuat konfigurasi meja lokal. Periksa sesi dan backend Local.
      </div>
    )
  }

  const promos = promosData.data

  return (
    <div className="container mx-auto py-2">
      {/* Connection Status Indicator */}
      <ConnectionStatus
        isConnected={currentSocketData.isConnected}
        reconnectAttempt={currentSocketData.reconnectAttempt}
      />
      <div className="flex justify-between">
        <h1 className="text-accent-silver mb-8 text-center text-xl font-bold">
          {sessionData?.user.branch.code} — {sessionData?.user.branch.name}
        </h1>
        <h1 className="text-accent-silver mb-8 text-center text-xl font-bold">
          Hallo: {currentUser.name}
        </h1>
      </div>
      {sessionData && (
        <p className={`mb-4 text-sm ${sessionData.authorization.authorizationValid ? 'text-green-300' : 'text-amber-300'}`}>
          Otorisasi offline: {sessionData.authorization.authorizationValid ? 'aktif' : 'kedaluwarsa'}.
          Lease berakhir:{' '}
          {sessionData.authorization.offlineLeaseExpiresAt
            ? new Date(sessionData.authorization.offlineLeaseExpiresAt).toLocaleString('id-ID')
            : 'belum tersinkronisasi'}.
          Sesi aktif tetap dapat dihentikan dan difinalisasi.
        </p>
      )}
      <p className="mb-4 text-sm text-gray-300">
        Sinkronisasi: {syncStatusError ? 'status tidak tersedia' : syncStatus
          ? `${syncStatus.pending} menunggu, ${syncStatus.blocked} tertahan, ${syncStatus.acknowledged} diterima Cloud`
          : 'memuat status'}.
        {syncStatus?.lastErrorCode
          ? ` Kode terakhir: ${syncStatus.lastErrorCode}.`
          : ''}
      </p>
      <h2 className="mb-4 text-lg font-semibold text-gray-200">Daftar Meja Biliar</h2>
      {filteredTables.some((table) => table.pricingTiers.length === 0) && (
        <p className="mb-4 text-amber-300">
          Belum ada tarif aktif untuk cabang ini. Publikasikan konfigurasi harga dari Cloud.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredTables.map((table) => (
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
