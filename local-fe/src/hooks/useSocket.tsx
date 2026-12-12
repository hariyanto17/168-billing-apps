import React from 'react'
import { io, Socket } from 'socket.io-client'

const useSocket = (socketUrl: string | undefined, enabled = true) => {
  const [socket, setSocket] = React.useState<Socket | null>(null)
  const [isSocketConnected, setIsSocketConnected] = React.useState(false)
  const [reconnectAttempt, setReconnectAttempt] = React.useState(0)
  const reconnectTimerRef = React.useRef<NodeJS.Timeout | null>(null)

  React.useEffect(() => {
    if (!enabled) return

    if (!socketUrl) {
      console.error('[Socket] URL tidak valid:', socketUrl)
      return
    }

    const socketInstance = io(socketUrl, {
      transports: ['polling', 'websocket'],  // Prioritize polling for stability
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: Infinity,
      timeout: 10000,                 // 10s connection timeout
      autoConnect: true,
      forceNew: false,
      withCredentials: true,
    })

    socketInstance.on('connect', () => {
      console.log('[Socket] ✅ Connected to:', socketUrl)
      setIsSocketConnected(true)
      setReconnectAttempt(0)

      // Clear any pending manual reconnect timer
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
    })

    socketInstance.on('disconnect', (reason) => {
      console.warn('[Socket] ⚠️ Disconnected:', reason, socketUrl)
      setIsSocketConnected(false)

      // If server disconnected us, try to reconnect
      if (reason === 'io server disconnect') {
        console.log('[Socket] Server disconnected, attempting reconnect...')
        socketInstance.connect()
      }
    })

    socketInstance.on('connect_error', (error) => {
      console.error('[Socket] ❌ Connection error:', error.message, socketUrl)
      setIsSocketConnected(false)
      setReconnectAttempt((prev) => prev + 1)
    })

    socketInstance.on('reconnect', (attemptNumber) => {
      console.log('[Socket] 🔄 Reconnected after', attemptNumber, 'attempts')
      setIsSocketConnected(true)
      setReconnectAttempt(0)
    })

    socketInstance.on('reconnect_attempt', (attemptNumber) => {
      console.log('[Socket] 🔄 Reconnect attempt:', attemptNumber)
      setReconnectAttempt(attemptNumber)
    })

    socketInstance.on('reconnect_error', (error) => {
      console.error('[Socket] ❌ Reconnect error:', error.message)
    })

    socketInstance.on('reconnect_failed', () => {
      console.error('[Socket] ❌ Reconnection failed after all attempts')
      // Manually try to reconnect after a delay
      reconnectTimerRef.current = setTimeout(() => {
        console.log('[Socket] 🔄 Manual reconnect attempt...')
        socketInstance.connect()
      }, 5000)
    })

    setSocket(socketInstance)

    return () => {
      console.log('[Socket] Cleaning up:', socketUrl)
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
      }
      socketInstance.removeAllListeners()
      socketInstance.disconnect()
    }
  }, [enabled, socketUrl])

  return {
    socket: enabled ? socket : null,
    isSocketConnected: enabled && isSocketConnected,
    reconnectAttempt: enabled ? reconnectAttempt : 0,
  }
}
export default useSocket
