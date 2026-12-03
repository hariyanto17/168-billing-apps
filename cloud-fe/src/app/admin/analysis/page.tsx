'use client'

import DailyIncomeBarChart from '@/components/DailyIncomeBarChart'
import HourlyVisitsChart from '@/components/HourlyVisitsChart'
import PopularTableBarChart from '@/components/PopularTableBarChart'
import DayOfWeekVisitsChart from '@/components/DayOfWeekVisitsChart'
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { TransactionDoc } from '@/utils/interface'
import { useCallback, useEffect, useMemo, useState } from 'react'

const Analysis = () => {
  const [showLanscapeAllert, setShowLanscapeAllert] = useState(false)

  // Calculate date range (1 month ago)
  const oneMonthAgo = useMemo(() => {
    const date = new Date()
    date.setMonth(date.getMonth() - 1)
    date.setHours(0, 0, 0, 0)
    return date.toISOString().split('T')[0]
  }, [])

  const today = useMemo(() => {
    return new Date().toISOString().split('T')[0]
  }, [])

  // Fetch transactions from PostgreSQL API
  const { data, isLoading } = useGetTransactionsQuery({
    startDate: oneMonthAgo,
    endDate: today,
  })

  // Transform PostgreSQL data to chart-compatible format
  const transactions = useMemo(() => {
    if (!data?.data) return []

    return data.data.map(
      (trx): TransactionDoc => ({
        ...trx,
        // Map PostgreSQL fields to Firebase-compatible fields for charts
        transactionType: trx.location,
        createBy: trx.cashierName,
        tableNumber: trx.switch,
        // Ensure dates are Date objects
        createdAt: trx.createdAt ? new Date(trx.createdAt) : new Date(),
        startTime: trx.startTime ? new Date(trx.startTime) : new Date(),
        endTime: trx.endTime ? new Date(trx.endTime) : new Date(),
      })
    )
  }, [data])

  useEffect(() => {
    const checkOrientation = () => {
      if (window.innerHeight > window.innerWidth && window.innerWidth < 768) {
        setShowLanscapeAllert(true)
      } else {
        setShowLanscapeAllert(false)
      }
    }

    checkOrientation()
    window.addEventListener('resize', checkOrientation)

    return () => window.removeEventListener('resize', checkOrientation)
  }, [])

  useEffect(() => {
    if (showLanscapeAllert) {
      const timer = setTimeout(() => {
        setShowLanscapeAllert(false)
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [showLanscapeAllert])

  if (isLoading) {
    return <div className="text-center text-xl">Loading analysis...</div>
  }

  return (
    <div className="container mx-auto p-8">
      {showLanscapeAllert && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/50 p-8 text-center md:hidden landscape:hidden">
          <div className="bg-secondary-dark rounded-xl p-8">
            <h2 className="text-accent-silver mb-2 text-xl font-bold">
              Putar Perangkat Anda
            </h2>
            <p className="text-gray-400">
              Mohon gunakan mode landscape untuk melihat grafik dengan lebih
              jelas.
            </p>
          </div>
        </div>
      )}

      <h1 className="text-accent-silver mb-8 text-center text-2xl font-bold">
        Analisis Transaksi Meja (1 Bulan Terakhir)
      </h1>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <DailyIncomeBarChart transactions={transactions} />
        <HourlyVisitsChart transactions={transactions} />
        <DayOfWeekVisitsChart transactions={transactions} />
        <PopularTableBarChart
          transactions={transactions}
          transactionType="PS"
        />
        <PopularTableBarChart
          transactions={transactions}
          transactionType="vip1"
        />
        <PopularTableBarChart
          transactions={transactions}
          transactionType="vip2"
        />
      </div>
    </div>
  )
}

export default Analysis
