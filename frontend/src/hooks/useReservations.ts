import { firestoreDb } from '@/config/firebase'
import useSocket from '@/hooks/useSocket'
import { collection, getDocs, orderBy, query } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { RootState } from '@/lib/redux/store'
import employeeApiClient from '@/services/employeeApiClient'

const useReservations = () => {
  const [reservations, setReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const { currentUser } = useSelector((state: RootState) => state.user)

  console.log(
    'useSocket',
    process.env.NEXT_PUBLIC_SOCKET_VIP1_URL,
    process.env.NEXT_PUBLIC_SOCKET_VIP2_URL,
    process.env.NEXT_PUBLIC_SOCKET_PS_URL
  )

  const { socket: socketVip1, isSocketConnected: isVip1Connected } = useSocket(
    process.env.NEXT_PUBLIC_SOCKET_VIP1_URL
  )
  const { socket: socketVip2, isSocketConnected: isVip2Connected } = useSocket(
    process.env.NEXT_PUBLIC_SOCKET_VIP2_URL
  )
  const { socket: socketPS, isSocketConnected: isPsConnected } = useSocket(
    process.env.NEXT_PUBLIC_SOCKET_PS_URL
  )

  const fetchReservations = useCallback(async () => {
    if (!currentUser) return

    setLoading(true)
    try {
      let data: any[] = []

      // Employee: use API
      if (currentUser.role === 'employee') {
        const apiReservations = await employeeApiClient.getReservations()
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
      const psData = data.filter((item: any) => item.location === 'PS')
      const vip1Data = data.filter((item: any) => item.location === 'vip1')
      const vip2Data = data.filter((item: any) => item.location === 'vip2')

      if (isPsConnected && socketPS) socketPS.emit('sync_reservations', psData)
      if (isVip1Connected && socketVip1)
        socketVip1.emit('sync_reservations', vip1Data)
      if (isVip2Connected && socketVip2)
        socketVip2.emit('sync_reservations', vip2Data)
    } catch (error) {
      console.error('Error fetching reservations:', error)
    } finally {
      setLoading(false)
    }
  }, [
    currentUser,
    socketPS,
    socketVip1,
    socketVip2,
    isPsConnected,
    isVip1Connected,
    isVip2Connected,
  ])

  useEffect(() => {
    fetchReservations()
  }, [fetchReservations])

  return { reservations, fetchReservations, loading }
}

export default useReservations
