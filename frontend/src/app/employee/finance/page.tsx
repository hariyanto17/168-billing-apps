'use client'
import { useState, useEffect } from 'react'
import { useSelector } from 'react-redux'
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
} from 'firebase/firestore'
import { firestoreDb } from '@/config/firebase'
import { RootState } from '@/lib/redux/store'
import { TransactionDoc } from '@/utils/interface'

interface PaymentData {
  id: string
  date: string
  amount: number
  paymentType: 'tunai' | 'qris'
  timestamp: number
  // The following fields might not be available in every transaction
  slotId?: number
}

// Helper function to create a timezone-agnostic YYYY-MM-DD string from a Date object
const toYYYYMMDD = (date: Date) => {
  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  return `${year}-${month}-${day}`
}

const Finance = () => {
  const [payments, setPayments] = useState<PaymentData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const [dailyData, setDailyData] = useState<{
    [date: string]: { tunai: number; qris: number; total: number }
  }>({})
  const [weeklyTotalCash, setWeeklyTotalCash] = useState(0)
  const [weeklyTotalQris, setWeeklyTotalQris] = useState(0)
  const [weeklyGrandTotal, setWeeklyGrandTotal] = useState(0)

  useEffect(() => {
    const fetchTransactions = async () => {
      if (!user) return

      setIsLoading(true)
      try {
        const transactionsCollection = collection(firestoreDb, 'transactions')

        // Calculate the start date for the query (7 days ago)
        const oneWeekAgo = new Date()
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)
        oneWeekAgo.setHours(0, 0, 0, 0)

        let transactionsQuery

        // If user is admin, fetch all data. Otherwise, filter by user ID.
        if (user.role === 'admin') {
          transactionsQuery = query(
            transactionsCollection,
            where('createdAt', '>=', oneWeekAgo)
          )
        } else {
          transactionsQuery = query(
            transactionsCollection,
            where('createBy', '==', user.name),
            where('createdAt', '>=', oneWeekAgo)
          )
        }

        const querySnapshot = await getDocs(transactionsQuery)
        const fetchedPayments = querySnapshot.docs.map((doc) => {
          const data = doc.data() as TransactionDoc
          const transactionDate = (data.createdAt as Timestamp).toDate()

          // Adjust date for business hours (00:00-02:00 belongs to the previous day)
          // If the transaction happened between midnight (hour 0) and 2 AM (hour 1),
          // subtract one day to count it as part of the previous business day.
          if (transactionDate.getHours() < 2) {
            transactionDate.setDate(transactionDate.getDate() - 1)
          }

          return {
            id: doc.id,
            date: toYYYYMMDD(transactionDate), // Use the adjusted date
            amount: data.totalAmount,
            paymentType: data.paymentType,
            timestamp: transactionDate.getTime(),
          }
        })
        setPayments(fetchedPayments.sort((a, b) => a.timestamp - b.timestamp))
      } catch (error) {
        console.error('Error fetching transactions: ', error)
      }
      setIsLoading(false)
    }

    fetchTransactions()
  }, [user])

  useEffect(() => {
    // Adjust "today" to match the business day logic
    const now = new Date()
    if (now.getHours() < 2) {
      // If it's between 00:00 and 02:00, the business day is still "yesterday"
      now.setDate(now.getDate() - 1)
    }
    const today = now
    today.setHours(0, 0, 0, 0)

    const oneWeekAgo = new Date(today)
    oneWeekAgo.setDate(today.getDate() - 6) // Data for today and last 6 days = 7 days

    const aggregatedData: {
      [date: string]: { tunai: number; qris: number; total: number }
    } = {}
    let totalCashForWeek = 0
    let totalQrisForWeek = 0

    // Initialize data for the last 7 days (including today)
    for (let i = 0; i < 7; i++) {
      const date = new Date(oneWeekAgo)
      date.setDate(oneWeekAgo.getDate() + i)
      const dateString = toYYYYMMDD(date) // Use helper for consistency
      aggregatedData[dateString] = { tunai: 0, qris: 0, total: 0 }
    }

    // Aggregate actual payments within the last 7 days
    payments.forEach((payment) => {
      // Check if payment falls within the last 7 days
      // The key `payment.date` now reliably exists in `aggregatedData`
      if (aggregatedData[payment.date]) {
        if (payment.paymentType === 'tunai') {
          aggregatedData[payment.date].tunai += payment.amount
          totalCashForWeek += payment.amount
        } else if (payment.paymentType === 'qris') {
          aggregatedData[payment.date].qris += payment.amount
          totalQrisForWeek += payment.amount
        }
        aggregatedData[payment.date].total += payment.amount
      }
    })

    setDailyData(aggregatedData)
    setWeeklyTotalCash(totalCashForWeek)
    setWeeklyTotalQris(totalQrisForWeek)
    setWeeklyGrandTotal(totalCashForWeek + totalQrisForWeek)
  }, [payments])

  const sortedDates = Object.keys(dailyData).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime()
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

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <div className="card p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">
            Pemasukan Tunai Minggu Ini
          </p>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(weeklyTotalCash)}
          </p>
        </div>
        <div className="card p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">
            Pemasukan QRIS Minggu Ini
          </p>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(weeklyTotalQris)}
          </p>
        </div>
        <div className="card border-primary-cta border-2 p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">
            Total Pemasukan Minggu Ini
          </p>
          <p className="text-accent-silver text-3xl font-bold">
            {formatCurrency(weeklyGrandTotal)}
          </p>
        </div>
      </div>

      <h2 className="mb-6 text-2xl font-bold text-gray-200">
        Pemasukan 7 Hari Terakhir
      </h2>

      <div className="bg-secondary-dark overflow-x-auto rounded-lg shadow-lg">
        <table className="w-full table-auto text-left">
          <thead className="bg-secondary-dark/50">
            <tr>
              <th className="rounded-tl-lg p-4 text-sm font-semibold text-gray-300">
                Tanggal
              </th>
              <th className="p-4 text-sm font-semibold text-gray-300">Tunai</th>
              <th className="p-4 text-sm font-semibold text-gray-300">QRIS</th>
              <th className="rounded-tr-lg p-4 text-sm font-semibold text-gray-300">
                Total Harian
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedDates.map((dateString) => {
              const data = dailyData[dateString]
              const displayDate = new Date(dateString).toLocaleDateString(
                'id-ID',
                {
                  weekday: 'short',
                  day: '2-digit',
                  month: 'short',
                }
              )
              return (
                <tr
                  key={dateString}
                  className="border-b border-gray-700 transition-colors duration-150 last:border-b-0 hover:bg-gray-700"
                >
                  <td className="p-4 text-gray-200">{displayDate}</td>
                  <td className="p-4 text-gray-200">
                    {formatCurrency(data.tunai)}
                  </td>
                  <td className="p-4 text-gray-200">
                    {formatCurrency(data.qris)}
                  </td>
                  <td className="text-accent-silver p-4 font-extrabold">
                    {formatCurrency(data.total)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default Finance
