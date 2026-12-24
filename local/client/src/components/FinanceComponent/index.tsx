'use client'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import {
  useGetTransactionsQuery,
  usePrintFinanceDailySummaryMutation,
} from '@/lib/redux/api/transactionApi'
import { useGetProductSalesQuery } from '@/lib/redux/api/productApi'
import { RootState } from '@/lib/redux/store'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import { allocateProductPayment } from '@shared-utils/finance'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import DateTimePicker from '@/components/ui/DateTimePicker'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

const getCurrentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const FinanceComponent = () => {
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const router = useRouter()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [printFinanceSummary, { isLoading: isPrintingSummary }] =
    usePrintFinanceDailySummaryMutation()
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth)
  const now = new Date()
  const currentMonth = getCurrentMonth()
  const [selectedYear, selectedMonthNumber] = selectedMonth
    .split('-')
    .map(Number)
  const monthEndDay = new Date(selectedYear, selectedMonthNumber, 0).getDate()
  const isCurrentMonth = selectedMonth === currentMonth
  const lastReportDay = isCurrentMonth ? now.getDate() : monthEndDay
  const queryStartDate = toYYYYMMDD(
    new Date(selectedYear, selectedMonthNumber - 1, 0)
  )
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
  } = useGetTransactionsQuery({
    startDate: queryStartDate,
    endDate: reportEndDate,
    userName: user?.role === 'employee' ? user.name : undefined,
  })
  const {
    currentData: productSalesResponse,
    isLoading: isLoadingProductSales,
    error: productSalesError,
  } = useGetProductSalesQuery({
    startDate: queryStartDate,
    endDate: reportEndDate,
  })

  useErrorHandler(isLoading, error)
  useErrorHandler(isLoadingProductSales, productSalesError)

  const { dailyData, monthlyTotals } = useMemo(() => {
    const aggregatedData: Record<
      string,
      {
        meja: { tunai: number; transfer: number }
        alcohol: { tunai: number; transfer: number }
        produk: { tunai: number; transfer: number }
        total: number
      }
    > = {}

    const totals = {
      mejaTunai: 0,
      mejaTransfer: 0,
      alcoholTunai: 0,
      alcoholTransfer: 0,
      produkTunai: 0,
      produkTransfer: 0,
      grandTotal: 0,
    }

    for (let day = 1; day <= lastReportDay; day++) {
      const dateString = toYYYYMMDD(
        new Date(selectedYear, selectedMonthNumber - 1, day)
      )
      aggregatedData[dateString] = {
        meja: { tunai: 0, transfer: 0 },
        alcohol: { tunai: 0, transfer: 0 },
        produk: { tunai: 0, transfer: 0 },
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

        const recordedPayments = tx.payments ?? []
        const paymentEntries =
          recordedPayments.length > 0
            ? recordedPayments
            : [{ paymentType: tx.paymentType, amount: tx.totalAmount }]

        for (const payment of paymentEntries) {
          const paymentType = payment.paymentType
          if (paymentType !== 'tunai' && paymentType !== 'transfer') continue

          if (tx.transactionKind === 'product') {
            const categoryAmounts = allocateProductPayment(
              payment.amount,
              tx.items ?? []
            )
            daily.alcohol[paymentType] += categoryAmounts.alcohol
            daily.produk[paymentType] += categoryAmounts.produk
            if (paymentType === 'tunai') {
              totals.alcoholTunai += categoryAmounts.alcohol
              totals.produkTunai += categoryAmounts.produk
            } else {
              totals.alcoholTransfer += categoryAmounts.alcohol
              totals.produkTransfer += categoryAmounts.produk
            }
          } else {
            daily.meja[paymentType] += payment.amount
            if (paymentType === 'tunai') totals.mejaTunai += payment.amount
            else totals.mejaTransfer += payment.amount
          }
          daily.total += payment.amount
          totals.grandTotal += payment.amount
        }
      })
    }
    if (productSalesResponse?.status === 'success') {
      productSalesResponse.data.forEach((sale) => {
        const transactionDate = new Date(sale.createdAt)
        if (transactionDate.getHours() < 4) {
          transactionDate.setDate(transactionDate.getDate() - 1)
        }
        const daily = aggregatedData[toYYYYMMDD(transactionDate)]
        if (!daily) return
        for (const payment of sale.payments) {
          if (payment.paymentType !== 'tunai' && payment.paymentType !== 'transfer') continue
          const categoryAmounts = allocateProductPayment(payment.amount, sale.items)
          daily.alcohol[payment.paymentType] += categoryAmounts.alcohol
          daily.produk[payment.paymentType] += categoryAmounts.produk
          if (payment.paymentType === 'tunai') {
            totals.alcoholTunai += categoryAmounts.alcohol
            totals.produkTunai += categoryAmounts.produk
          } else {
            totals.alcoholTransfer += categoryAmounts.alcohol
            totals.produkTransfer += categoryAmounts.produk
          }
          daily.total += payment.amount
          totals.grandTotal += payment.amount
        }
      })
    }

    return { dailyData: aggregatedData, monthlyTotals: totals }
  }, [
    lastReportDay,
    paymentsResponse,
    productSalesResponse,
    selectedMonthNumber,
    selectedYear,
  ])

  const handleRowClick = (date: string) => {
    if (user?.role === 'employee') {
      router.push(`/employee/transaction/${date}`)
      return
    }
    router.push(`/admin/transaction/${date}`)
  }

  const handlePrintSummary = async (date: string) => {
    try {
      await printFinanceSummary(date).unwrap()
      showSuccessAlert('Ringkasan harian berhasil dicetak')
    } catch (error) {
      console.error('Error printing daily finance summary:', error)
      showErrorAlert('Gagal mencetak ringkasan harian')
    }
  }

  const sortedDates = Object.keys(dailyData).sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime()
  )

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`
  }

  const incomeSummary = [
    {
      label: 'Meja · Tunai',
      code: 'MT',
      accent: 'border-cyan-300/15 bg-cyan-300/10 text-cyan-200',
      value: monthlyTotals.mejaTunai,
      isOverall: false,
    },
    {
      label: 'Meja · Transfer',
      code: 'MT',
      accent: 'border-blue-300/15 bg-blue-300/10 text-blue-200',
      value: monthlyTotals.mejaTransfer,
      isOverall: false,
    },
    {
      label: 'Alcohol · Tunai',
      code: 'AT',
      accent: 'border-emerald-300/15 bg-emerald-300/10 text-emerald-200',
      value: monthlyTotals.alcoholTunai,
      isOverall: false,
    },
    {
      label: 'Alcohol · Transfer',
      code: 'AT',
      accent: 'border-teal-300/15 bg-teal-300/10 text-teal-200',
      value: monthlyTotals.alcoholTransfer,
      isOverall: false,
    },
    {
      label: 'Produk · Tunai',
      code: 'PT',
      accent: 'border-emerald-300/15 bg-emerald-300/10 text-emerald-200',
      value: monthlyTotals.produkTunai,
      isOverall: false,
    },
    {
      label: 'Produk · Transfer',
      code: 'PT',
      accent: 'border-sky-300/15 bg-sky-300/10 text-sky-200',
      value: monthlyTotals.produkTransfer,
      isOverall: false,
    },
    {
      label: 'Total Keseluruhan',
      code: 'Σ',
      accent: 'border-cyan-200/20 bg-cyan-200/10 text-cyan-100',
      value: monthlyTotals.grandTotal,
      isOverall: true,
    },
  ]

  if (isLoading || isLoadingProductSales) {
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
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-accent-silver text-3xl font-bold sm:text-4xl">
          Data Pemasukan
        </h1>
        <div className="w-full sm:w-64 sm:translate-y-1">
          <DateTimePicker
            mode="month"
            value={selectedMonth}
            maxDate={now}
            onChange={(value) => {
              if (value && value <= currentMonth) setSelectedMonth(value)
            }}
          />
        </div>
      </header>
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {incomeSummary.map(({ label, value, code, accent, isOverall }) => (
          <article
            key={label}
            className={`group relative min-w-0 overflow-hidden rounded-2xl border p-5 text-left shadow-lg transition duration-200 hover:-translate-y-0.5 hover:shadow-xl ${
              isOverall
                ? 'border-cyan-300/25 bg-gradient-to-br from-cyan-950 via-slate-900 to-blue-950 shadow-cyan-950/30 hover:border-cyan-200/40'
                : 'border-white/10 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 shadow-black/25 hover:border-cyan-300/25'
            }`}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-10 h-28 w-28 rounded-full bg-cyan-300/10 blur-3xl transition group-hover:bg-cyan-300/20"
            />
            <div className="relative flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-bold tracking-wide shadow-inner ${accent}`}
              >
                {code}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-100">
                  {label}
                </p>
                <p className="mt-0.5 text-xs text-gray-400">
                  Pemasukan bulanan
                </p>
              </div>
            </div>
            <p
              className={`relative mt-5 truncate font-bold tracking-tight ${
                isOverall ? 'text-2xl text-white' : 'text-xl text-gray-100'
              }`}
            >
              {formatCurrency(value)}
            </p>
            <p className="relative mt-1 text-xs text-gray-400 capitalize">
              {monthLabel}
            </p>
          </article>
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
            <div key={dateString} className="flex flex-col gap-2">
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleRowClick(dateString)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    handleRowClick(dateString)
                  }
                }}
                className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-5 shadow-lg shadow-black/25 transition duration-200 hover:-translate-y-0.5 hover:border-cyan-300/25 hover:shadow-xl hover:shadow-cyan-950/25 focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:outline-none"
              >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-14 -right-10 h-32 w-32 rounded-full bg-cyan-300/10 blur-3xl transition group-hover:bg-cyan-300/20"
              />
              <div className="relative mb-4 flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-300/70 uppercase">
                    Ringkasan harian
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-white">
                    {displayDate}
                  </h3>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-cyan-200 transition group-hover:border-cyan-200/20 group-hover:bg-cyan-300/10">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    className="h-4 w-4"
                  >
                    <path
                      d="M4 10h12m-5-5 5 5-5 5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>

              <div className="relative divide-y divide-white/[0.06]">
                <div className="flex items-center justify-between">
                  <span className="py-2 text-sm text-gray-400">
                    Meja (Tunai)
                  </span>
                  <span className="py-2 text-sm font-medium text-gray-200">
                    {formatCurrency(data.meja.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="py-2 text-sm text-gray-400">
                    Meja (Transfer)
                  </span>
                  <span className="py-2 text-sm font-medium text-gray-200">
                    {formatCurrency(data.meja.transfer)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="py-2 text-sm text-gray-400">
                    Alcohol (Tunai)
                  </span>
                  <span className="py-2 text-sm font-medium text-gray-200">
                    {formatCurrency(data.alcohol.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="py-2 text-sm text-gray-400">
                    Alcohol (Transfer)
                  </span>
                  <span className="py-2 text-sm font-medium text-gray-200">
                    {formatCurrency(data.alcohol.transfer)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="py-2 text-sm text-gray-400">
                    Produk (Tunai)
                  </span>
                  <span className="py-2 text-sm font-medium text-gray-200">
                    {formatCurrency(data.produk.tunai)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="py-2 text-sm text-gray-400">
                    Produk (Transfer)
                  </span>
                  <span className="py-2 text-sm font-medium text-gray-200">
                    {formatCurrency(data.produk.transfer)}
                  </span>
                </div>
              </div>

              <div className="relative mt-3 flex items-center justify-between gap-3 rounded-xl border border-cyan-200/10 bg-cyan-300/[0.06] px-3 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-cyan-100">
                    Total harian
                  </span>
                </div>
                <span className="text-lg font-extrabold whitespace-nowrap text-white">
                  {formatCurrency(data.total)}
                </span>
              </div>
              </div>
              <button
                type="button"
                onClick={() => void handlePrintSummary(dateString)}
                disabled={isPrintingSummary}
                className="rounded-lg border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isPrintingSummary ? 'Mencetak...' : 'Cetak Ringkasan'}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default FinanceComponent
