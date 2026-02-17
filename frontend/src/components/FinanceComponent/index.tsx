'use client'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { RootState } from '@/lib/redux/store'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

const FinanceComponent = () => {
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showErrorAlert } = useAppDispatch()
  const router = useRouter()

  // Use RTK Query directly for transactions
  const { data: paymentsResponse, isLoading, error } = useGetTransactionsQuery()

  // State for daily aggregated data
  const [dailyData, setDailyData] = useState<{
    [date: string]: {
      vip1: { tunai: number; qris: number }
      vip2: { tunai: number; qris: number }
      product: { tunai: number; qris: number }
      total: number
    }
  }>({})

  // States for weekly totals
  const [weeklyTotals, setWeeklyTotals] = useState({
    vip1Tunai: 0,
    vip1Qris: 0,
    vip2Tunai: 0,
    vip2Qris: 0,
    productTunai: 0,
    productQris: 0,
    grandTotal: 0,
  })

  // Show error alert if any
  useEffect(() => {
    if (error) {
      showErrorAlert('Gagal mengambil data transaksi: ' + error)
    }
  }, [error])

  useEffect(() => {
    // Adjust "today" to match the business day logic
    const now = new Date()
    if (now.getHours() < 2) {
      // If it's between 00:00 and 02:00, the business day is still "yesterday"
      now.setDate(now.getDate() - 1)
    }
    const today = now
    today.setHours(0, 0, 0, 0)

    const oneMonthAgo = new Date(today)
    oneMonthAgo.setDate(today.getDate() - 29) // Data for today and last 29 days = 30 days

    const aggregatedData: {
      [date: string]: {
        vip1: { tunai: number; qris: number }
        vip2: { tunai: number; qris: number }
        product: { tunai: number; qris: number }
        total: number
      }
    } = {}

    // Initialize weekly totals
    const totals = {
      vip1Tunai: 0,
      vip1Qris: 0,
      vip2Tunai: 0,
      vip2Qris: 0,
      productTunai: 0,
      productQris: 0,
      grandTotal: 0,
    }

    // Initialize data for the last 30 days (including today)
    for (let i = 0; i < 30; i++) {
      const date = new Date(oneMonthAgo)
      date.setDate(oneMonthAgo.getDate() + i)
      const dateString = toYYYYMMDD(date) // Use helper for consistency
      aggregatedData[dateString] = {
        vip1: { tunai: 0, qris: 0 },
        vip2: { tunai: 0, qris: 0 },
        product: { tunai: 0, qris: 0 },
        total: 0,
      }
    }

    // Map payments to expected shape and aggregate
    if (paymentsResponse && paymentsResponse.status === 'success') {
      const payments = paymentsResponse.data
      payments.forEach((tx) => {
        // Convert createdAt to JS Date
        const transactionDate =
          tx.createdAt instanceof Date
            ? tx.createdAt
            : typeof tx.createdAt?.toDate === 'function'
              ? tx.createdAt.toDate()
              : new Date(
                  typeof tx.createdAt === 'string' ||
                  typeof tx.createdAt === 'number'
                    ? tx.createdAt
                    : ''
                )
        // Business day adjustment
        if (transactionDate.getHours() < 2) {
          transactionDate.setDate(transactionDate.getDate() - 1)
        }
        const dateString = toYYYYMMDD(transactionDate)
        if (aggregatedData[dateString]) {
          const daily = aggregatedData[dateString]
          const transactionType =
            typeof tx.transactionType === 'string'
              ? tx.transactionType.toLowerCase()
              : tx.transactionType
          const paymentType = tx.paymentType
          const amount = tx.totalAmount
          // VIP 1
          if (transactionType === 'vip1') {
            if (paymentType === 'tunai') {
              daily.vip1.tunai += amount
              totals.vip1Tunai += amount
            } else if (paymentType === 'qris') {
              daily.vip1.qris += amount
              totals.vip1Qris += amount
            }
          }
          // VIP 2
          else if (transactionType === 'vip2') {
            if (paymentType === 'tunai') {
              daily.vip2.tunai += amount
              totals.vip2Tunai += amount
            } else if (paymentType === 'qris') {
              daily.vip2.qris += amount
              totals.vip2Qris += amount
            }
          }
          // PS
          else if (transactionType === 'ps' || transactionType === 'PS') {
            if (paymentType === 'tunai') {
              daily.product.tunai += amount
              totals.productTunai += amount
            } else if (paymentType === 'qris') {
              daily.product.qris += amount
              totals.productQris += amount
            }
          }
          daily.total += amount
          totals.grandTotal += amount
        }
      })
    } else if (paymentsResponse && paymentsResponse.status === 'error') {
      showErrorAlert(
        'Gagal mengambil data transaksi: ' + paymentsResponse.message
      )
    }

    setDailyData(aggregatedData)
    setWeeklyTotals(totals)
  }, [paymentsResponse])

  const handleRowClick = (date: string) => {
    if (user?.role === 'employee') {
      router.push(`/employee/transaction/${date}`)
      return
    }
    router.push(`/admin/transaction/${date}`)
  }

  const sortedDates = Object.keys(dailyData).sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime()
  )

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`
  }

  if (isLoading) {
    return (
      <div className="container mx-auto flex h-screen items-center justify-center py-8">
        <h1 className="text-accent-silver text-4xl font-bold">
          Loading data...
        </h1>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-8">
      <h1 className="text-accent-silver mb-8 text-center text-4xl font-bold">
        Data Pemasukan
      </h1>

      <div className="mb-8 flex flex-wrap gap-6">
        {weeklyTotals.vip1Tunai > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">VIP 1 (Tunai) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.vip1Tunai)}
            </p>
          </div>
        )}
        {weeklyTotals.vip1Qris > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">VIP 1 (QRIS) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.vip1Qris)}
            </p>
          </div>
        )}
        {weeklyTotals.vip2Tunai > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">VIP 2 (Tunai) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.vip2Tunai)}
            </p>
          </div>
        )}
        {weeklyTotals.vip2Qris > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">VIP 2 (QRIS) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.vip2Qris)}
            </p>
          </div>
        )}
        {weeklyTotals.productTunai > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">PS (Tunai) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.productTunai)}
            </p>
          </div>
        )}
        {weeklyTotals.productQris > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">PS (QRIS) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.productQris)}
            </p>
          </div>
        )}
      </div>
      <div className="card border-primary-cta mb-8 border-2 p-5 text-center">
        <p className="mb-2 text-sm text-gray-400">Total Pemasukan 1 Bulan</p>
        <div className="text-accent-silver text-3xl font-bold">
          {formatCurrency(weeklyTotals.grandTotal)}
        </div>
      </div>

      <h2 className="mb-6 text-2xl font-bold text-gray-200">
        Pemasukan 1 Bulan Terakhir
      </h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sortedDates.map((dateString) => {
          const data = dailyData[dateString]
          const displayDate = new Date(dateString).toLocaleDateString('id-ID', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
          })
          return (
            <div
              key={dateString}
              onClick={() => handleRowClick(dateString)}
              className="card hover:border-primary-cta cursor-pointer border border-gray-700 p-6 transition-all duration-150 hover:shadow-lg"
            >
              <div className="mb-4 border-b border-gray-700 pb-4">
                <h3 className="text-accent-silver text-lg font-bold">
                  {displayDate}
                </h3>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">VIP 1 (Tunai)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.vip1.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">VIP 1 (QRIS)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.vip1.qris)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">VIP 2 (Tunai)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.vip2.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">VIP 2 (QRIS)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.vip2.qris)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">PS (Tunai)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.product.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">PS (QRIS)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.product.qris)}
                  </span>
                </div>
              </div>

              <div className="mt-4 border-t border-gray-700 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-300">
                    Total Harian
                  </span>
                  <span className="text-accent-silver text-lg font-extrabold">
                    {formatCurrency(data.total)}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default FinanceComponent
