import { firestoreDb } from '@/config/firebase'
import useSocket from '@/hooks/useSocket'
import { collection, getDocs, orderBy, query } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'

const useReservations = () => {
  const [reservations, setReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  console.log('useSocket', process.env.NEXT_PUBLIC_SOCKET_VIP1_URL, process.env.NEXT_PUBLIC_SOCKET_VIP2_URL, process.env.NEXT_PUBLIC_SOCKET_PS_URL)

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
    setLoading(true)
    try {
      const q = query(
        collection(firestoreDb, 'reservations'),
        orderBy('createdAt', 'desc')
      )
      const snapshot = await getDocs(q)
      const data = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }))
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
