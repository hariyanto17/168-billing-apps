'use client'
import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { getSafeDate } from '@/utils/getSafeDate'
import { ProductManagement, TransactionDoc } from '@/utils/interface'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

interface PaymentData {
  id: string
  date: string
  amount: number
  paymentType: 'tunai' | 'qris'
  timestamp: number
  slotId?: number
  transactionType: ProductManagement['type']
}

const FinanceComponent = () => {
  const [payments, setPayments] = useState<PaymentData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showErrorAlert } = useAppDispatch()
  const router = useRouter()

  // State for daily aggregated data
  const [dailyData, setDailyData] = useState<{
    [date: string]: {
      table: { tunai: number; qris: number }
      product: { tunai: number; qris: number }
      total: number
    }
  }>({})

  // States for weekly totals
  const [weeklyTotals, setWeeklyTotals] = useState({
    tableTunai: 0,
    tableQris: 0,
    productTunai: 0,
    productQris: 0,
    grandTotal: 0,
  })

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
          const transactionDate = getSafeDate(data.createdAt)

          // Adjust date for business hours (00:00-02:00 belongs to the previous day)
          // If the transaction happened between midnight (hour 0) and 2 AM (hour 1),
          // subtract one day to count it as part of the previous business day.
          if (transactionDate.getHours() < 4) {
            transactionDate.setDate(transactionDate.getDate() - 1)
          }

          return {
            id: doc.id,
            date: toYYYYMMDD(transactionDate),
            amount: data.totalAmount,
            paymentType: data.paymentType,
            timestamp: transactionDate.getTime(),
            transactionType: data.transactionType,
            startTime: getSafeDate(data.startTime),
            endTime: getSafeDate(data.endTime),
            relatedTransactionId: data.relatedTransactionId,
          }
        })
        setPayments(fetchedPayments.sort((a, b) => a.timestamp - b.timestamp))
      } catch (error: any) {
        showErrorAlert('Gagal mengambil data transaksi: ' + error.message)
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
      [date: string]: {
        table: { tunai: number; qris: number }
        product: { tunai: number; qris: number }
        total: number
      }
    } = {}

    // Initialize weekly totals
    const totals = {
      tableTunai: 0,
      tableQris: 0,
      productTunai: 0,
      productQris: 0,
      grandTotal: 0,
    }

    // Initialize data for the last 7 days (including today)
    for (let i = 0; i < 7; i++) {
      const date = new Date(oneWeekAgo)
      date.setDate(oneWeekAgo.getDate() + i)
      const dateString = toYYYYMMDD(date) // Use helper for consistency
      aggregatedData[dateString] = {
        table: { tunai: 0, qris: 0 },
        product: { tunai: 0, qris: 0 },
        total: 0,
      }
    }

    // Aggregate actual payments within the last 7 days
    payments.forEach((payment) => {
      if (aggregatedData[payment.date]) {
        const daily = aggregatedData[payment.date]
        if (payment.transactionType === 'vip1') {
          if (payment.paymentType === 'tunai') {
            daily.table.tunai += payment.amount
            totals.tableTunai += payment.amount
          } else if (payment.paymentType === 'qris') {
            daily.table.qris += payment.amount
            totals.tableQris += payment.amount
          }
        } else if (payment.transactionType === 'PS') {
          if (payment.paymentType === 'tunai') {
            daily.product.tunai += payment.amount
            totals.productTunai += payment.amount
          } else if (payment.paymentType === 'qris') {
            daily.product.qris += payment.amount
            totals.productQris += payment.amount
          }
        }
        daily.total += payment.amount
        totals.grandTotal += payment.amount
      }
    })

    setDailyData(aggregatedData)
    setWeeklyTotals(totals)
  }, [payments])

  const handleRowClick = (date: string) => {
    if (user?.role === 'employee') {
      router.push(`/employee/transaction/${date}`)
      return
    }
    router.push(`/admin/transaction/${date}`)
  }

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

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">Meja (Tunai) Minggu Ini</p>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(weeklyTotals.tableTunai)}
          </p>
        </div>
        <div className="card p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">Meja (QRIS) Minggu Ini</p>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(weeklyTotals.tableQris)}
          </p>
        </div>
        <div className="card p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">PS (Tunai) Minggu Ini</p>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(weeklyTotals.productTunai)}
          </p>
        </div>
        <div className="card p-5 text-center">
          <p className="mb-2 text-sm text-gray-400">PS (QRIS) Minggu Ini</p>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(weeklyTotals.productQris)}
          </p>
        </div>
      </div>
      <div className="card border-primary-cta mb-8 border-2 p-5 text-center">
        <p className="mb-2 text-sm text-gray-400">Total Pemasukan Minggu Ini</p>
        <div className="text-accent-silver text-3xl font-bold">
          {formatCurrency(weeklyTotals.grandTotal)}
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
              <th className="p-4 text-sm font-semibold text-gray-300">
                Meja (Tunai)
              </th>
              <th className="p-4 text-sm font-semibold text-gray-300">
                Meja (QRIS)
              </th>
              <th className="p-4 text-sm font-semibold text-gray-300">
                PS (Tunai)
              </th>
              <th className="p-4 text-sm font-semibold text-gray-300">
                PS (QRIS)
              </th>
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
                  onClick={() => handleRowClick(dateString)}
                  className="cursor-pointer border-b border-gray-700 transition-colors duration-150 last:border-b-0 hover:bg-gray-700"
                >
                  <td className="p-4 text-gray-200">{displayDate}</td>
                  <td className="p-4 text-gray-200">
                    {formatCurrency(data.table.tunai)}
                  </td>
                  <td className="p-4 text-gray-200">
                    {formatCurrency(data.table.qris)}
                  </td>
                  <td className="p-4 text-gray-200">
                    {formatCurrency(data.product.tunai)}
                  </td>
                  <td className="p-4 text-gray-200">
                    {formatCurrency(data.product.qris)}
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

export default FinanceComponent
