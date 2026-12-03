'use client'

import { useEffect, useState } from 'react'

interface ConnectionStatusProps {
  isConnected: boolean
  serverName?: string
  reconnectAttempt?: number
}

const ConnectionStatus = ({
  isConnected,
  serverName = 'Server',
  reconnectAttempt = 0,
}: ConnectionStatusProps) => {
  const [show, setShow] = useState(false)
  const [lastDisconnect, setLastDisconnect] = useState<Date | null>(null)

  useEffect(() => {
    if (!isConnected) {
      setShow(true)
      setLastDisconnect(new Date())
    } else {
      // Hide after 3 seconds when connected
      const timer = setTimeout(() => setShow(false), 3000)
      return () => clearTimeout(timer)
    }
  }, [isConnected])

  if (!show) return null

  return (
    <div
      className={`fixed top-4 right-4 z-50 rounded-lg px-4 py-3 shadow-lg transition-all duration-300 ${
        isConnected
          ? 'bg-green-500 text-white'
          : 'bg-red-500 text-white animate-pulse'
      }`}
    >
      <div className="flex items-center gap-2">
        <div
          className={`h-3 w-3 rounded-full ${
            isConnected ? 'bg-white' : 'bg-white animate-ping'
          }`}
        />
        <div>
          <div className="font-semibold">
            {isConnected ? '✅ Terhubung' : '⚠️ Koneksi Terputus'}
          </div>
          <div className="text-sm opacity-90">
            {isConnected ? (
              `${serverName} - Siap`
            ) : (
              <>
                {serverName}
                {reconnectAttempt > 0 && (
                  <span className="ml-1">
                    (Mencoba reconnect... #{reconnectAttempt})
                  </span>
                )}
              </>
            )}
          </div>
          {!isConnected && lastDisconnect && (
            <div className="text-xs opacity-75 mt-1">
              Terputus pada:{' '}
              {lastDisconnect.toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ConnectionStatus
