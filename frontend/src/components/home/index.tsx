'use client'

import { firestoreDb } from '@/config/firebase'
import { RootState } from '@/lib/redux/store'
import {
  ActiveSession,
  PaymentData,
  PlaystationManagement,
  Promo,
  Table,
  TableManagement,
} from '@/utils/interface'
import { collection, getDocs } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { io, Socket } from 'socket.io-client'
import RelayCard from '../relayCard'
import PSRelayCard from '../psRelaycard'
import useSocket from '@/hooks/useSocket'

const HomeComponent = () => {
  const [filterType, setFilterType] = useState<'PS' | 'standard' | 'vip'>('PS')
  const [tables, setTables] = useState<Table[]>([])
  const [promos, setPromos] = useState<Promo[]>([])
  const [activeSessions, setActiveSessions] = useState<
    Map<string, ActiveSession>
  >(new Map())
  const [loading, setLoading] = useState(true)
  const { currentUser } = useSelector((state: RootState) => state.user)

  const { socket, isSocketConnected } = useSocket()

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch tables
        const tablesRef = collection(firestoreDb, 'tables')
        const tablesSnapshot = await getDocs(tablesRef)
        if (!tablesSnapshot.empty) {
          const tablesArray = tablesSnapshot.docs
            .map((doc) => ({
              id: doc.id,
              ...(doc.data() as Omit<Table, 'id'>),
            }))
            .sort((a, b) => a.name.localeCompare(b.name))
            console.log('Fetched tables:', tablesArray)
          setTables(tablesArray as Table[])
        }

        // Fetch promos
        const promosRef = collection(firestoreDb, 'promos')
        const promosSnapshot = await getDocs(promosRef)
        if (!promosSnapshot.empty) {
          const promosArray = promosSnapshot.docs.map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<Promo, 'id'>),
          }))
          setPromos(promosArray)
        }

        // // Fetch active sessions
        // const sessionsRef = collection(firestoreDb, 'activeSessions')
        // const sessionsSnapshot = await getDocs(sessionsRef)
        // const sessionsMap = new Map<string, ActiveSession>()
        // if (!sessionsSnapshot.empty) {
        //   sessionsSnapshot.docs.forEach((doc) => {
        //     sessionsMap.set(doc.id, {
        //       id: doc.id,
        //       ...(doc.data() as Omit<ActiveSession, 'id'>),
        //     })
        //   })
        // } else {
        //   sessionsMap.clear()
        // }
        // setActiveSessions(sessionsMap)
      } catch (error) {
        console.error('Error fetching data:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  const addPayment = useCallback((newPayment: PaymentData) => {}, [])

  if (loading) {
    return (
      <div className="container mx-auto py-2 text-center text-white">
        Memuat data meja...
      </div>
    )
  }

  return (
    <div className="container mx-auto py-2">
      <div className="flex justify-between">
        <h1 className="text-accent-silver mb-8 text-center text-xl font-bold">
          Daftar Meja Biliar
        </h1>
        <h1 className="text-accent-silver mb-8 text-center text-xl font-bold">
          Hallo: {currentUser.name}
        </h1>
      </div>
      <div className="mb-6 flex gap-4">
        {(['PS', 'standard', 'vip'] as const).map((type) => (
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
              : type === 'standard'
                ? 'Billiard Standard'
                : 'Billiard VIP'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tables
          .filter((table) => table.type === filterType)
          .map((table, index) =>
            filterType === 'PS' ? (
              <PSRelayCard
                key={table.id}
                tableData={table as PlaystationManagement}
                socket={socket}
                isConnected={isSocketConnected}
                promos={promos}
              />
            ) : (
              <RelayCard
                key={table.id}
                id={index + 1}
                tableData={table as TableManagement}
                onPaymentComplete={addPayment}
                promos={promos}
                activeSession={activeSessions.get(table.id) || null}
              />
            )
          )}
      </div>
    </div>
  )
}

export default HomeComponent
