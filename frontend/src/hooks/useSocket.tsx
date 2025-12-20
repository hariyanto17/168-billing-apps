import React from 'react'
import { io, Socket } from 'socket.io-client'

const useSocket = () => {
  const [socket, setSocket] = React.useState<Socket | null>(null)
  const [isSocketConnected, setIsSocketConnected] = React.useState(false)

  React.useEffect(() => {
    const socketUrl =
      process.env.NEXT_PUBLIC_PS_SOCKET_URL || 'http://192.168.1.40:2104'

    const socketInstance = io(socketUrl, {
      transports: ['websocket'],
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
