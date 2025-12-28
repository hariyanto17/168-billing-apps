import React from 'react'
import { io, Socket } from 'socket.io-client'

const useSocket = () => {
  const [socket, setSocket] = React.useState<Socket | null>(null)
  const [isSocketConnected, setIsSocketConnected] = React.useState(false)

  React.useEffect(() => {
    const socketUrl =
      process.env.NEXT_PUBLIC_PS_SOCKET_URL || 'http://192.168.1.40:2104'
    console.log('socketUrl', socketUrl)

    const socketInstance = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    })

    socketInstance.on('connect', () => {
      setIsSocketConnected(true)
    })

    socketInstance.on('disconnect', () => {
      setIsSocketConnected(false)
    })

    setSocket(socketInstance)

    return () => {
      socketInstance.disconnect()
    }
  }, [])

  return { socket, isSocketConnected }
}
export default useSocket
