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
  const { data: branches = [], isError: branchesError } = useGetBranchesQuery()

  const {
    data: paymentsResponse,
    isLoading,
    error,
  } = useGetTransactionsQuery({ branchId: branchId || undefined })

  useErrorHandler(isLoading, error)

  // State for daily aggregated data
  const [dailyData, setDailyData] = useState<{
    [date: string]: {
      vip1: { tunai: number; qris: number; bb: number }
      vip2: { tunai: number; qris: number; bb: number }
      ps: { tunai: number; qris: number; bb: number }
      total: number
    }
  }>({})

  // States for weekly totals
  const [weeklyTotals, setWeeklyTotals] = useState({
    vip1Tunai: 0,
    vip1Qris: 0,
    vip1Bb: 0,
    vip2Tunai: 0,
    vip2Qris: 0,
    vip2Bb: 0,
    productTunai: 0,
    productQris: 0,
    productBb: 0,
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
        vip1: { tunai: number; qris: number; bb: number }
        vip2: { tunai: number; qris: number; bb: number }
        ps: { tunai: number; qris: number; bb: number }
        total: number
      }
    } = {}

    // Initialize weekly totals
    const totals = {
      vip1Tunai: 0,
      vip1Qris: 0,
      vip1Bb: 0,
      vip2Tunai: 0,
      vip2Qris: 0,
      vip2Bb: 0,
      productTunai: 0,
      productQris: 0,
      productBb: 0,
      grandTotal: 0,
    }

    // Initialize data for the last 30 days (including today)
    for (let i = 0; i < 30; i++) {
      const date = new Date(oneMonthAgo)
      date.setDate(oneMonthAgo.getDate() + i)
      const dateString = toYYYYMMDD(date) // Use helper for consistency
      aggregatedData[dateString] = {
        vip1: { tunai: 0, qris: 0, bb: 0 },
        vip2: { tunai: 0, qris: 0, bb: 0 },
        ps: { tunai: 0, qris: 0, bb: 0 },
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
          // Use 'location' field from API (vip1, vip2, ps)
          const transactionLocation = tx.location?.toLowerCase() || 'vip2'
          const recordedPayments = tx.payments ?? []
          const paidAmount = recordedPayments.reduce(
            (sum, payment) => sum + payment.amount,
            0
          )
          const paymentEntries =
            recordedPayments.length > 0
              ? [
                  ...recordedPayments,
                  ...(tx.paymentStatus !== 'paid' && paidAmount < tx.totalAmount
                    ? [
                        {
                          paymentType: 'bb' as const,
                          amount: tx.totalAmount - paidAmount,
                        },
                      ]
                    : []),
                ]
              : [{ paymentType: tx.paymentType, amount: tx.totalAmount }]

          for (const payment of paymentEntries) {
            const amount = payment.amount
            const paymentType = payment.paymentType
            if (transactionLocation === 'vip1') {
              daily.vip1[paymentType] += amount
              if (paymentType === 'tunai') totals.vip1Tunai += amount
              else if (paymentType === 'qris') totals.vip1Qris += amount
              else totals.vip1Bb += amount
            } else if (transactionLocation === 'vip2') {
              daily.vip2[paymentType] += amount
              if (paymentType === 'tunai') totals.vip2Tunai += amount
              else if (paymentType === 'qris') totals.vip2Qris += amount
              else totals.vip2Bb += amount
            } else if (transactionLocation === 'ps') {
              daily.ps[paymentType] += amount
              if (paymentType === 'tunai') totals.productTunai += amount
              else if (paymentType === 'qris') totals.productQris += amount
              else totals.productBb += amount
            }
          }
          daily.total += tx.totalAmount
          totals.grandTotal += tx.totalAmount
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
      `/admin/transaction/${date}${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ''}`
    )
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
      <label className="mb-6 flex max-w-md flex-col gap-2 text-sm text-gray-300">
        Cabang laporan
        <select
          className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
        >
          <option value="">Semua cabang</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.code} — {branch.name}
            </option>
          ))}
        </select>
      </label>
      {branchesError && (
        <p className="mb-4 text-red-300">Gagal memuat daftar cabang.</p>
      )}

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
        {weeklyTotals.productBb > 0 && (
          <div className="card min-w-[200px] flex-1 p-5 text-center">
            <p className="mb-2 text-sm text-gray-400">PS (BB) 1 Bulan</p>
            <p className="text-2xl font-bold text-white">
              {formatCurrency(weeklyTotals.productBb)}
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
                  <span className="text-sm text-gray-400">VIP 1 (BB)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.vip1.bb)}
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
                  <span className="text-sm text-gray-400">VIP 2 (BB)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.vip2.bb)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">PS (Tunai)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.ps.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">PS (QRIS)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.ps.qris)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-400">PS (BB)</span>
                  <span className="text-gray-200">
                    {formatCurrency(data.ps.bb)}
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
