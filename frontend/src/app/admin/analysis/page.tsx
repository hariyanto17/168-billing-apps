'use client'

import DailyIncomeBarChart from '@/components/DailyIncomeBarChart'
import HourlyVisitsChart from '@/components/HourlyVisitsChart'
import PopularTableBarChart from '@/components/PopularTableBarChart'
import { firestoreDb } from '@/config/firebase'
import { ProductItem, TransactionDoc } from '@/utils/interface'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'

interface TransactionDetail extends TransactionDoc {
  id: string
  items: ProductItem[]
}

const Analysis = () => {
  const [transactions, setTransactions] = useState<TransactionDetail[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [busiestHours, setBusiestHours] = useState<number[]>([])
  const [mostFrequentTables, setMostFrequentTables] = useState<number[]>([])

  const fetchTransactions = useCallback(async () => {
    setIsLoading(true)
    try {
      const transactionsCollection = collection(firestoreDb, 'transactions')

      const oneMonthAgo = new Date()
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1)
      oneMonthAgo.setHours(0, 0, 0, 0)
      const transactionsQuery = query(
        transactionsCollection,
        where('createdAt', '>=', oneMonthAgo),
        where('transactionType', '==', 'table')
      )

      const querySnapshot = await getDocs(transactionsQuery)
      const fetchedTransactions = querySnapshot.docs
        .map((doc) => ({
          id: doc.id,
          ...(doc.data() as TransactionDoc),
        }))
        // Membersihkan data yang tidak memiliki startTime atau endTime
        .filter((trx) => trx.startTime && trx.endTime) as TransactionDetail[]

      setTransactions(fetchedTransactions)
    } catch (error) {
      console.error('Error fetching transactions: ', error)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTransactions()
  }, [fetchTransactions])

  useEffect(() => {
    if (transactions.length === 0) return

    // Analisis Jam Paling Ramai
    const hourCounts: Record<number, number> = {}
    transactions.forEach((trx) => {
      const startHour = trx.startTime.toDate().getHours()
      const endHour = trx.endTime.toDate().getHours()
      // Loop dari jam mulai sampai jam berakhir
      for (let hour = startHour; hour <= endHour; hour++) {
        hourCounts[hour] = (hourCounts[hour] || 0) + 1
      }
    })

    // Mengurutkan jam berdasarkan frekuensi (paling ramai dulu)
    const sortedHours = Object.keys(hourCounts)
      .map(Number)
      .sort((a, b) => hourCounts[b] - hourCounts[a])
      // Menyaring jam tutup (4 AM - 9 AM)
      .filter((hour) => hour < 4 || hour > 9)
    setBusiestHours(sortedHours)

    // Analisis Meja Paling Sering Dimainkan
    const tableCounts: Record<number, number> = {}
    transactions.forEach((trx) => {
      if (trx.tableNumber) {
        tableCounts[trx.tableNumber] = (tableCounts[trx.tableNumber] || 0) + 1
      }
    })

    // Mengurutkan meja berdasarkan frekuensi (paling laris dulu)
    const sortedTables = Object.keys(tableCounts)
      .map(Number)
      .sort((a, b) => tableCounts[b] - tableCounts[a])
    setMostFrequentTables(sortedTables)
  }, [transactions])

  if (isLoading) {
    return <div className="text-center text-xl">Loading analysis...</div>
  }

  return (
    <div className="container mx-auto p-8">
      <h1 className="text-accent-silver mb-8 text-center text-2xl font-bold">
        Analisis Transaksi Meja (1 Bulan Terakhir)
      </h1>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <DailyIncomeBarChart transactions={transactions} />
        <HourlyVisitsChart transactions={transactions} />
        <PopularTableBarChart transactions={transactions} />
      </div>
    </div>
  )
}

export default Analysis
