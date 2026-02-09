import { firestoreDb } from '@/config/firebase'
import useSocket from '@/hooks/useSocket'
import { collection, getDocs, orderBy, query } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { RootState } from '@/lib/redux/store'
import { useGetReservationsQuery } from '@/lib/redux/api/tablesPromoApi'

const useReservations = () => {
  const [reservations, setReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const { currentUser } = useSelector((state: RootState) => state.user)
  const { data: apiReservations = [], isLoading: isApiLoading } =
    useGetReservationsQuery(undefined, {
      skip: currentUser?.role !== 'employee',
    })

  const { socket: socketVip1, isSocketConnected: isVip1Connected } = useSocket(
    process.env.NEXT_PUBLIC_SOCKET_VIP1_URL
  )

  const fetchReservations = useCallback(async () => {
    if (!currentUser) return

    setLoading(true)
    try {
      let data: any[] = []

      // Employee: use API
      if (currentUser.role === 'employee') {
        data = apiReservations.map((res: any) => ({
          id: res.id,
          customerName: res.customerName,
          phoneNumber: res.phoneNumber,
          location: res.location,
          tableNumber: res.tableNumber,
          totalHours: res.totalHours,
          startTime: res.startTime,
          autoTurnOn: res.autoTurnOn,
          createBy: res.createBy,
          createdAt: res.createdAt,
        }))
      }
      // Admin: use Firestore
      else if (currentUser.role === 'admin') {
        const q = query(
          collection(firestoreDb, 'reservations'),
          orderBy('createdAt', 'desc')
        )
        const snapshot = await getDocs(q)
        data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
      }

      setReservations(data)

      // Sync to backend via socket
      const vip1Data = data.filter((item: any) => item.location === 'vip1')

      if (isVip1Connected && socketVip1)
        socketVip1.emit('sync_reservations', vip1Data)
    } catch (error) {
      console.error('Error fetching reservations:', error)
    } finally {
      setLoading(false)
    }
  }, [currentUser, socketVip1, isVip1Connected, apiReservations])

  useEffect(() => {
    fetchReservations()
  }, [fetchReservations])

  return { reservations, fetchReservations, loading }
}

export default useReservations
