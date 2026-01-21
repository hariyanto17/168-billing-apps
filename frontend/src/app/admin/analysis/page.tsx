'use client'

import DailyIncomeBarChart from '@/components/DailyIncomeBarChart'
import HourlyVisitsChart from '@/components/HourlyVisitsChart'
import PopularTableBarChart from '@/components/PopularTableBarChart'
import DayOfWeekVisitsChart from '@/components/DayOfWeekVisitsChart'
import { firestoreDb } from '@/config/firebase'
import { RootState } from '@/lib/redux/store'
import { getSafeDate } from '@/utils/getSafeDate'
import { ProductItem, TransactionDoc } from '@/utils/interface'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

interface TransactionDetail extends TransactionDoc {
  id: string
  items: ProductItem[]
}

const Analysis = () => {
  const [transactions, setTransactions] = useState<TransactionDetail[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [averageDailyIncome, setAverageDailyIncome] = useState(0)
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const [showLanscapeAllert, setShowLanscapeAllert] = useState(false)

  useEffect(() => {
    if (setShowLanscapeAllert) {
      setTimeout(() => {
        setShowLanscapeAllert(false)
      }, 3000)
    }
  }, [showLanscapeAllert])

  const fetchTransactions = useCallback(async () => {
    if (!user) return

    setIsLoading(true)
    try {
      const transactionsCollection = collection(firestoreDb, 'transactions')

      const oneMonthAgo = new Date()
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1)
      oneMonthAgo.setHours(0, 0, 0, 0)

      let transactionsQuery

      if (user.role === 'admin') {
        transactionsQuery = query(
          transactionsCollection,
          where('createdAt', '>=', oneMonthAgo)
        )
      } else {
        transactionsQuery = query(
          transactionsCollection,
          where('createBy', '==', user.name),
          where('createdAt', '>=', oneMonthAgo)
        )
      }

      const querySnapshot = await getDocs(transactionsQuery)
      let fetchedTransactions = querySnapshot.docs
        .map((doc) => ({
          id: doc.id,
          ...(doc.data() as TransactionDoc),
        }))
        // membersihkan data yang totalAmount null, undefined atau 0
        .filter(
          (trx) =>
            trx.totalAmount !== null &&
            trx.totalAmount !== undefined &&
            trx.totalAmount !== 0
        )
        // Membersihkan data yang tidak memiliki startTime atau endTime
        .filter((trx) => trx.startTime && trx.endTime) as TransactionDetail[]

      // Filter berdasarkan jumlah transaksi harian
      // Hitung rata-rata transaksi per hari
      const transactionsByDate: Record<string, TransactionDetail[]> = {}
      fetchedTransactions.forEach((trx) => {
        const dateKey =
          trx.createdAt instanceof Date
            ? trx.createdAt.toLocaleDateString('id-ID')
            : new Date(getSafeDate(trx.createdAt)).toLocaleDateString('id-ID')

        if (!transactionsByDate[dateKey]) {
          transactionsByDate[dateKey] = []
        }
        transactionsByDate[dateKey].push(trx)
      })

      const dailyTransactionCounts = Object.values(transactionsByDate).map(
        (txs) => txs.length
      )
      const averageTransactionsPerDay =
        dailyTransactionCounts.length > 0
          ? dailyTransactionCounts.reduce((a, b) => a + b, 0) /
            dailyTransactionCounts.length
          : 0

      const threshold = averageTransactionsPerDay * 0.5

      // Filter transaksi berdasarkan threshold
      const validDates = Object.entries(transactionsByDate)
        .filter(([, txs]) => txs.length >= threshold)
        .map(([date]) => date)

      fetchedTransactions = fetchedTransactions.filter((trx) => {
        const dateKey =
          trx.createdAt instanceof Date
            ? trx.createdAt.toLocaleDateString('id-ID')
            : new Date(getSafeDate(trx.createdAt)).toLocaleDateString('id-ID')
        return validDates.includes(dateKey)
      })

      // Hitung rata-rata pendapatan harian
      const incomeByDate: Record<string, number> = {}
      fetchedTransactions.forEach((trx) => {
        const dateKey =
          trx.createdAt instanceof Date
            ? trx.createdAt.toLocaleDateString('id-ID')
            : new Date(getSafeDate(trx.createdAt)).toLocaleDateString('id-ID')
        incomeByDate[dateKey] = (incomeByDate[dateKey] || 0) + trx.totalAmount
      })

      const dailyIncomes = Object.values(incomeByDate)
      const avgIncome =
        dailyIncomes.length > 0
          ? dailyIncomes.reduce((a, b) => a + b, 0) / dailyIncomes.length
          : 0

      setAverageDailyIncome(avgIncome)
      setTransactions(fetchedTransactions)
    } catch (error) {
      console.error('Error fetching transactions: ', error)
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    fetchTransactions()
  }, [fetchTransactions])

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
