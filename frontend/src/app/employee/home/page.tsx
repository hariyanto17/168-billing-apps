'use client'

import useSocket from '@/hooks/useSocket'
import useReservations from '@/hooks/useReservations'
import { RootState } from '@/lib/redux/store'
import { ProductManagement, Promo } from '@/utils/interface'
import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import RelayCard from '@/components/relayCard'
import offlineStorage from '@/services/offlineStorage'
import {
  useGetTablesQuery,
  useGetPromosQuery,
} from '@/lib/redux/api/tablesPromoApi'
import ConnectionStatus from '@/components/ConnectionStatus'

const Home = () => {
  const [filterType, setFilterType] = useState<'PS' | 'vip2' | 'vip1'>('vip1')
  const [tables, setTables] = useState<ProductManagement[]>([])
  const [promos, setPromos] = useState<Promo[]>([])

  const [loading, setLoading] = useState(true)
  const { currentUser } = useSelector((state: RootState) => state.user)
  const { showWarningAlert } = useAppDispatch()

  // RTK Query hooks for fetching data
  const { data: tablesData = [] } = useGetTablesQuery()
  const { data: promosData = [] } = useGetPromosQuery()

  // Sync reservations on mount (login)
  useReservations()

  // Inisialisasi 3 koneksi socket untuk masing-masing tipe
  const {
    socket: socketVip1,
    isSocketConnected: isConnectedVip1,
    reconnectAttempt: reconnectVip1,
  } = useSocket(process.env.NEXT_PUBLIC_SOCKET_VIP1_URL)
  const {
    socket: socketVip2,
    isSocketConnected: isConnectedVip2,
    reconnectAttempt: reconnectVip2,
  } = useSocket(process.env.NEXT_PUBLIC_SOCKET_VIP2_URL)
  const {
    socket: socketPS,
    isSocketConnected: isConnectedPS,
    reconnectAttempt: reconnectPS,
  } = useSocket(process.env.NEXT_PUBLIC_SOCKET_PS_URL)

  // Tentukan socket mana yang akan digunakan berdasarkan filterType yang aktif
  const currentSocketData = useMemo(() => {
    if (filterType === 'PS')
      return {
        socket: socketPS,
        isConnected: isConnectedPS,
        reconnectAttempt: reconnectPS,
        name: 'PlayStation',
      }
    if (filterType === 'vip2')
      return {
        socket: socketVip2,
        isConnected: isConnectedVip2,
        reconnectAttempt: reconnectVip2,
        name: 'VIP 2',
      }
    // Default ke vip1
    return {
      socket: socketVip1,
      isConnected: isConnectedVip1,
      reconnectAttempt: reconnectVip1,
      name: 'VIP 1',
    }
  }, [
    filterType,
    socketPS,
    isConnectedPS,
    reconnectPS,
    socketVip2,
    isConnectedVip2,
    reconnectVip2,
    socketVip1,
    isConnectedVip1,
    reconnectVip1,
  ])

  useEffect(() => {
    const processData = () => {
      try {
        // Process tables from RTK Query
        if (tablesData && Array.isArray(tablesData)) {
          const tablesArray = tablesData
            .map((table: any) => ({
              id: table.id,
              name: table.name,
              switch: table.switch,
              type: table.type?.toLowerCase() || 'ps',
              pricingTiers: table.pricingTiers || [],
            }))
            .sort((a, b) => a.name.localeCompare(b.name))
          setTables(tablesArray as ProductManagement[])
          // Cache in offline storage
          offlineStorage.saveTables(tablesArray)
        }

        // Process promos from RTK Query
        if (promosData && Array.isArray(promosData)) {
          const promosArray = promosData.map((promo: any) => ({
            id: promo.id,
            name: promo.name,
            totalHour: promo.totalHour,
            price: promo.price,
            promoCode: promo.promoCode,
          }))
          setPromos(promosArray)
          // Cache in offline storage
          offlineStorage.savePromos(promosArray)
        }

        if (tablesData.length > 0 && promosData.length > 0) {
          setLoading(false)
        }
      } catch (error) {
        console.warn('[Employee Home] Process error:', error)
        // Fallback to offline storage
        const cachedTables = offlineStorage.getTables()
        const cachedPromos = offlineStorage.getPromos()

        if (cachedTables) {
          setTables(cachedTables as ProductManagement[])
        }
        if (cachedPromos) {
          setPromos(cachedPromos as Promo[])
        }

        if (!cachedTables || !cachedPromos) {
          showWarningAlert('Tidak dapat memuat data. Periksa koneksi server.')
        }
        setLoading(false)
      }
    }

    processData()
  }, [tablesData, promosData, showWarningAlert])

  const handleRefreshData = () => {
    if (currentSocketData.socket && currentSocketData.isConnected) {
      currentSocketData.socket.emit('request_initial_state')
    } else {
      showWarningAlert('Koneksi ke server terputus.')
    }
  }

  const filteredTables = useMemo(() => {
    return tables.filter((table) => table.type === filterType)
  }, [tables, filterType])

  if (loading) {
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
        serverName={currentSocketData.name}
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
      <div className="mb-6 flex">
        <div className="flex flex-1 gap-4">
          {(['vip1', 'vip2', 'PS'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`rounded px-4 py-2 font-semibold transition-colors ${
                filterType === type
                  ? 'bg-primary-cta text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {type === 'PS'
                ? 'PlayStation'
                : type === 'vip1'
                  ? 'VIP 1'
                  : type === 'vip2'
                    ? 'VIP 2'
                    : 'Billiard VIP'}
            </button>
          ))}
        </div>
        <button
          onClick={handleRefreshData}
          className="mb-2 rounded bg-gray-600 px-4 py-2 text-xs font-semibold text-white hover:bg-gray-700"
          title="Refresh data dari server"
        >
          🔄 Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredTables.map((table) => (
          <RelayCard
            key={table.id}
            tableData={table as ProductManagement}
            socket={currentSocketData.socket}
            isConnected={currentSocketData.isConnected}
            promos={promos}
          />
        ))}
      </div>
    </div>
  )
}

export default Home
