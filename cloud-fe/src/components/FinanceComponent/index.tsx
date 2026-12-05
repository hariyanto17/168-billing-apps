'use client'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { RootState } from '@/lib/redux/store'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import DateTimePicker from '@/components/ui/DateTimePicker'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

const getCurrentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const FinanceComponent = () => {
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const router = useRouter()
  const [branchId, setBranchId] = useState('')
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth)
  const {
    data: branches = [],
    isLoading: branchesLoading,
    isError: branchesError,
  } = useGetBranchesQuery()
  const reportBranchId = branchId || branches[0]?.id
  const now = new Date()
  const currentMonth = getCurrentMonth()
  const [selectedYear, selectedMonthNumber] = selectedMonth
    .split('-')
    .map(Number)
  const monthEndDay = new Date(selectedYear, selectedMonthNumber, 0).getDate()
  const isCurrentMonth = selectedMonth === currentMonth
  const lastReportDay = isCurrentMonth ? now.getDate() : monthEndDay
  const reportStartDate = `${selectedMonth}-01`
  const reportEndDate = `${selectedMonth}-${String(lastReportDay).padStart(2, '0')}`
  const monthLabel = new Date(
    selectedYear,
    selectedMonthNumber - 1,
    1
  ).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })

  const {
    currentData: paymentsResponse,
    isLoading,
    error,
  } = useGetTransactionsQuery(
    {
      branchId: reportBranchId,
      startDate: reportStartDate,
      endDate: reportEndDate,
    },
    { skip: !reportBranchId }
  )

  useErrorHandler(isLoading, error)

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  const { dailyData, monthlyTotals } = useMemo(() => {
    const aggregatedData: Record<
      string,
      {
        meja: { tunai: number; qris: number }
        produk: { tunai: number; qris: number }
        total: number
      }
    > = {}

    const totals = {
      mejaTunai: 0,
      mejaQris: 0,
      produkTunai: 0,
      produkQris: 0,
      grandTotal: 0,
    }

    for (let day = 1; day <= lastReportDay; day++) {
      const dateString = toYYYYMMDD(
        new Date(selectedYear, selectedMonthNumber - 1, day)
      )
      aggregatedData[dateString] = {
        meja: { tunai: 0, qris: 0 },
        produk: { tunai: 0, qris: 0 },
        total: 0,
      }
    }

    if (paymentsResponse?.status === 'success') {
      paymentsResponse.data.forEach((tx) => {
        const transactionDate = new Date(tx.endTime)

        if (transactionDate.getHours() < 4) {
          transactionDate.setDate(transactionDate.getDate() - 1)
        }
        const dateString = toYYYYMMDD(transactionDate)
        const daily = aggregatedData[dateString]
        if (!daily) return

        const transactionLocation = tx.location?.toLowerCase()
        const recordedPayments = tx.payments ?? []
        const paymentEntries =
          recordedPayments.length > 0
            ? recordedPayments
            : [{ paymentType: tx.paymentType, amount: tx.totalAmount }]

        for (const payment of paymentEntries) {
          const paymentType = payment.paymentType
          if (paymentType !== 'tunai' && paymentType !== 'qris') continue

          if (transactionLocation === 'ps') {
            daily.produk[paymentType] += payment.amount
            if (paymentType === 'tunai') totals.produkTunai += payment.amount
            else totals.produkQris += payment.amount
          } else {
            daily.meja[paymentType] += payment.amount
            if (paymentType === 'tunai') totals.mejaTunai += payment.amount
            else totals.mejaQris += payment.amount
          }
          daily.total += payment.amount
          totals.grandTotal += payment.amount
        }
      })
    }

    return { dailyData: aggregatedData, monthlyTotals: totals }
  }, [lastReportDay, paymentsResponse, selectedMonthNumber, selectedYear])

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

  const incomeSummary = [
    { label: 'Total Pemasukan Meja Tunai', value: monthlyTotals.mejaTunai },
    { label: 'Total Pemasukan Meja QRIS', value: monthlyTotals.mejaQris },
    { label: 'Total Pemasukan Produk Tunai', value: monthlyTotals.produkTunai },
    { label: 'Total Pemasukan Produk QRIS', value: monthlyTotals.produkQris },
    {
      label: 'Total Keseluruhan',
      value: monthlyTotals.grandTotal,
      isOverall: true,
    },
  ]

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

      <div className="mb-6 max-w-xs">
        <DateTimePicker
          mode="month"
          label="Bulan pemasukan"
          value={selectedMonth}
          maxDate={now}
          onChange={(value) => {
            if (value && value <= currentMonth) setSelectedMonth(value)
          }}
        />
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {incomeSummary.map(({ label, value, isOverall }) => (
          <div
            key={label}
            className={`card min-w-0 p-5 text-center ${
              isOverall ? 'border-primary-cta border-2' : ''
            }`}
          >
            <p className="mb-2 text-sm text-gray-400">{label}</p>
            <p
              className={`font-bold ${
                isOverall
                  ? 'text-accent-silver text-3xl'
                  : 'text-2xl text-white'
              }`}
            >
              {formatCurrency(value)}
            </p>
            <p className="mt-2 text-xs text-gray-500 capitalize">
              {monthLabel}
            </p>
          </div>
        ))}
      </div>

      <h2 className="mb-6 text-2xl font-bold text-gray-200">
        Pemasukan {monthLabel}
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
