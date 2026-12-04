'use client'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { RootState } from '@/lib/redux/store'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

const FinanceComponent = () => {
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const router = useRouter()
  const [branchId, setBranchId] = useState('')
  const {
    data: branches = [],
    isLoading: branchesLoading,
    isError: branchesError,
  } = useGetBranchesQuery()
  const reportBranchId = branchId || branches[0]?.id

  const {
    data: paymentsResponse,
    isLoading,
    error,
  } = useGetTransactionsQuery(
    { branchId: reportBranchId },
    { skip: !reportBranchId }
  )

  useErrorHandler(isLoading, error)

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  // State for daily aggregated data
  const [dailyData, setDailyData] = useState<{
    [date: string]: {
      meja: { tunai: number; qris: number }
      produk: { tunai: number; qris: number }
      total: number
    }
  }>({})

  // States for weekly totals
  const [weeklyTotals, setWeeklyTotals] = useState({
    mejaTunai: 0,
    mejaQris: 0,
    produkTunai: 0,
    produkQris: 0,
    grandTotal: 0,
  })

  useEffect(() => {
    // Adjust "today" to match the business day logic
    // Business day runs from 10:00 AM to 4:00 AM the following day
    // If it's before 10:00 AM, the business day is still "yesterday"
    const now = new Date()
    if (now.getHours() < 10) {
      now.setDate(now.getDate() - 1)
    }
    const today = now
    today.setHours(0, 0, 0, 0)

    const oneMonthAgo = new Date(today)
    oneMonthAgo.setDate(today.getDate() - 29) // Data for today and last 29 days = 30 days

    const aggregatedData: {
      [date: string]: {
        meja: { tunai: number; qris: number }
        produk: { tunai: number; qris: number }
        total: number
      }
    } = {}

    // Initialize weekly totals
    const totals = {
      mejaTunai: 0,
      mejaQris: 0,
      produkTunai: 0,
      produkQris: 0,
      grandTotal: 0,
    }

    // Initialize data for the last 30 days (including today)
    for (let i = 0; i < 30; i++) {
      const date = new Date(oneMonthAgo)
      date.setDate(oneMonthAgo.getDate() + i)
      const dateString = toYYYYMMDD(date) // Use helper for consistency
      aggregatedData[dateString] = {
        meja: { tunai: 0, qris: 0 },
        produk: { tunai: 0, qris: 0 },
        total: 0,
      }
    }

    // Map payments to expected shape and aggregate
    if (paymentsResponse && paymentsResponse.status === 'success') {
      const payments = paymentsResponse.data
      payments.forEach((tx) => {
        // Convert endTime to JS Date - API returns ISO string
        const transactionDate =
          tx.endTime instanceof Date
            ? new Date(tx.endTime)
            : new Date(tx.endTime)

        // Business day adjustment (before 4 AM = previous day)
        // Business day runs from 10:00 AM to 4:00 AM the following day
        if (transactionDate.getHours() < 4) {
          transactionDate.setDate(transactionDate.getDate() - 1)
        }
        const dateString = toYYYYMMDD(transactionDate)
        if (aggregatedData[dateString]) {
          const daily = aggregatedData[dateString]
          const transactionLocation = tx.location?.toLowerCase()
          const recordedPayments = tx.payments ?? []
          const paymentEntries =
            recordedPayments.length > 0
              ? recordedPayments
              : [{ paymentType: tx.paymentType, amount: tx.totalAmount }]

          for (const payment of paymentEntries) {
            const amount = payment.amount
            const paymentType = payment.paymentType
            if (paymentType !== 'tunai' && paymentType !== 'qris') continue

            if (transactionLocation === 'ps') {
              daily.produk[paymentType] += amount
              if (paymentType === 'tunai') totals.produkTunai += amount
              else totals.produkQris += amount
            } else {
              daily.meja[paymentType] += amount
              if (paymentType === 'tunai') totals.mejaTunai += amount
              else totals.mejaQris += amount
            }
            daily.total += amount
            totals.grandTotal += amount
          }
        }
      })
    }

    setDailyData(aggregatedData)
    setWeeklyTotals(totals)
  }, [paymentsResponse])

  const handleRowClick = (date: string) => {
    if (user?.role === 'employee') {
      router.push(`/employee/transaction/${date}`)
      return
    }
    router.push(
      `/admin/transaction/${date}${reportBranchId ? `?branchId=${encodeURIComponent(reportBranchId)}` : ''}`
    )
  }

  const sortedDates = Object.keys(dailyData).sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime()
  )

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`
  }

  if (isLoading || branchesLoading) {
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
      {branchesError && (
        <p className="mb-4 text-red-300">Gagal memuat daftar cabang.</p>
      )}

      <div className="mb-8 flex flex-wrap gap-6">
        {weeklyTotals.mejaTunai > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">Meja (Tunai) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.mejaTunai)}
            </p>
          </div>
        )}
        {weeklyTotals.mejaQris > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">Meja (QRIS) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.mejaQris)}
            </p>
          </div>
        )}
        {weeklyTotals.produkTunai > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">Produk (Tunai) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.produkTunai)}
            </p>
          </div>
        )}
        {weeklyTotals.produkQris > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">Produk (QRIS) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.produkQris)}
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
                  <span className="text-sm text-gray-400">Meja (Tunai)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.meja.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">Meja (QRIS)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.meja.qris)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">Produk (Tunai)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.produk.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">Produk (QRIS)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.produk.qris)}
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
