'use client'

import React, { useEffect, useCallback, useState } from 'react'
import useSocket from '@/hooks/useSocket'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppDispatch'
import {
  useGetTodayPendingOrdersQuery,
  useGetTodayConfirmedOrdersQuery,
  useUpdateOrderStatusMutation,
} from '@/lib/redux/api/productOrderApi'
import {
  setPendingOrders,
  setConfirmedOrders,
  addPendingOrder,
  addConfirmedOrder,
  moveToConfirmed,
  clearNewProductFlag,
} from '@/lib/redux/slice/productOrderSlice'
import type { ProductOrder } from '@/lib/redux/api/productOrderApi'

const ProductOrder = () => {
  const { dispatch: appDispatch } = useAppDispatch()
  const [activeTab, setActiveTab] = useState<'pending' | 'confirmed'>('pending')

  // Selectors from Redux slice
  const pendingOrders = useAppSelector((state) => state.productOrder.pendingOrders)
  const confirmedOrders = useAppSelector((state) => state.productOrder.confirmedOrders)
  const isNewProduct = useAppSelector((state) => state.productOrder.isNewProduct)

  // Use ProductOrder type from API
  const orderItems = pendingOrders[0]?.orderItems ?? []
  const sampleOrder: ProductOrder = {
    id: '',
    tableId: '',
    totalAmount: 0,
    status: 'pending',
    paymentType: 'qris',
    createdAt: '',
    updatedAt: '',
    table: { id: '', name: '', switch: 0, type: 'vip1' },
    orderItems: [],
  }

  // Socket connection for VIP-1
  const { socket, isSocketConnected, reconnectAttempt } = useSocket(
    process.env.NEXT_PUBLIC_SOCKET_VIP1_URL || process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'
  )

  const [updateStatus] = useUpdateOrderStatusMutation()

  // Fetch initial data via API
  const { data: pendingData } = useGetTodayPendingOrdersQuery()
  const { data: confirmedData } = useGetTodayConfirmedOrdersQuery()

  // Initialize data from API
  useEffect(() => {
    if (pendingData?.data) {
      appDispatch(setPendingOrders(pendingData.data))
    }
  }, [pendingData, appDispatch])

  useEffect(() => {
    if (confirmedData?.data) {
      appDispatch(setConfirmedOrders(confirmedData.data))
    }
  }, [confirmedData, appDispatch])

  // Handle new product notification
  const handleNewProductNotification = useCallback(() => {
    if (isNewProduct) {
      // Play notification sound
      const audio = new Audio('/notification.mp3')
      audio.play().catch(() => {
        // Ignore errors if audio can't play
      })

      // Show browser notification if permitted
      if (Notification.permission === 'granted') {
        new Notification('Pesanan Produk Baru', {
          body: 'Ada pesanan produk baru yang perlu dikonfirmasi!',
          icon: '/icon-192x192.png',
        })
      }

      // Clear the flag after showing notification
      appDispatch(clearNewProductFlag())
    }
  }, [isNewProduct, appDispatch])

  useEffect(() => {
    handleNewProductNotification()
  }, [handleNewProductNotification])

  // Listen to socket events
  useEffect(() => {
    if (!socket) return

    // Listen for pending orders update
    socket.on('today_orders_pending', (orders: ProductOrder[]) => {
      console.log('[ProductOrder] Received pending orders:', orders)
      appDispatch(setPendingOrders(orders))
    })

    // Listen for confirmed orders update
    socket.on('today_orders_confirmed', (orders: ProductOrder[]) => {
      console.log('[ProductOrder] Received confirmed orders:', orders)
      appDispatch(setConfirmedOrders(orders))
    })

    // Listen for new order - this triggers isNewProduct flag
    socket.on('new_product_order', (order: ProductOrder) => {
      console.log('[ProductOrder] New order received:', order)
      if (order.status === 'pending') {
        appDispatch(addPendingOrder(order))
      } else if (order.status === 'confirmed') {
        appDispatch(addConfirmedOrder(order))
      }
    })

    return () => {
      socket.off('today_orders_pending')
      socket.off('today_orders_confirmed')
      socket.off('new_product_order')
    }
  }, [socket, appDispatch])

  // Handle confirm order
  const handleConfirmOrder = async (orderId: string) => {
    try {
      await updateStatus({ id: orderId, status: 'confirmed' }).unwrap()

      // Find the order and move to confirmed via Redux
      const order = pendingOrders.find((o) => o.id === orderId)
      if (order) {
        appDispatch(moveToConfirmed({ orderId, order }))
      }
    } catch (error) {
      console.error('[ProductOrder] Failed to confirm order:', error)
      alert('Gagal mengkonfirmasi pesanan')
    }
  }

  // Format currency
  const formatRupiah = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
    }).format(amount)
  }

  // Format time
  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // Render order card
  const renderOrderCard = (order: typeof sampleOrder, isPending: boolean) => (
    <div
      key={order.id}
      className="mb-4 rounded-lg bg-primary-dark p-4 shadow-md"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="text-lg font-bold text-white">
            {order.table?.type?.toUpperCase() } Meja {order.table?.switch}
          </span>
          <span className="ml-2 text-xs text-gray-400">
            {formatTime(order.createdAt)}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="rounded bg-gray-600 px-2 py-1 text-xs font-semibold text-white">
            {order.paymentType?.toUpperCase() || 'BELUM BAYAR'}
          </span>
          <span className={`rounded px-2 py-1 text-xs font-semibold ${order.status === 'pending' ? 'bg-yellow-600 text-white' : 'bg-green-600 text-white'}`}>
            {order.status === 'pending' ? 'MENUNGGU' : 'DIKONFIRMASI'}
          </span>
        </div>
      </div>

      {/* Items */}
      <div className="mb-3 space-y-2">
        {order.orderItems?.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between text-sm"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded bg-gray-700 text-white">
                {item.quantity}
              </span>
              <span className="text-gray-300">{item.product?.name}</span>
            </div>
            <span className="text-gray-400">
              {formatRupiah(item.price * item.quantity)}
            </span>
          </div>
        ))}
      </div>

      {/* Total */}
      <div className="border-t border-gray-600 pt-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white">Total</span>
          <span className="text-lg font-bold text-green-400">
            {formatRupiah(order.totalAmount)}
          </span>
        </div>
        {order.note && (
          <p className="mt-2 text-sm italic text-gray-400">
            Catatan: {order.note}
          </p>
        )}
      </div>

      {/* Confirm Button for pending orders */}
      {isPending && order.status === 'pending' && (
        <button
          onClick={() => handleConfirmOrder(order.id)}
          className="mt-3 w-full rounded bg-blue-600 py-2 font-semibold text-white transition-colors hover:bg-blue-700"
        >
          ✓ Konfirmasi Pesanan
        </button>
      )}
    </div>
  )

  return (
    <div className="container mx-auto p-4">
      {/* Tabs */}
      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setActiveTab('pending')}
          className={`flex-1 rounded-lg py-3 text-center font-semibold transition-colors ${activeTab === 'pending'
              ? 'bg-yellow-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
        >
          <span className="flex items-center justify-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-yellow-500 text-xs font-bold text-black">
              {pendingOrders.length}
            </span>
            Menunggu Konfirmasi
          </span>
        </button>
        <button
          onClick={() => setActiveTab('confirmed')}
          className={`flex-1 rounded-lg py-3 text-center font-semibold transition-colors ${activeTab === 'confirmed'
              ? 'bg-green-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
        >
          <span className="flex items-center justify-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-500 text-xs font-bold text-black">
              {confirmedOrders.length}
            </span>
            Dikonfirmasi
          </span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'pending' ? (
        <div className="h-[calc(100vh-220px)] overflow-y-auto pr-2">
          {pendingOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-500">
              <svg className="mb-4 h-16 w-16 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <p className="text-lg">Tidak ada pesanan menunggu</p>
            </div>
          ) : (
            pendingOrders.map((order) => renderOrderCard(order, true))
          )}
        </div>
      ) : (
        <div className="h-[calc(100vh-220px)] overflow-y-auto pr-2">
          {confirmedOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-500">
              <svg className="mb-4 h-16 w-16 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-lg">Tidak ada pesanan dikonfirmasi</p>
            </div>
          ) : (
            confirmedOrders.map((order) => renderOrderCard(order, false))
          )}
        </div>
      )}
    </div>
  )
}

export default ProductOrder
