// 'use client'

// import DailyIncomeBarChart from '@/components/DailyIncomeBarChart'
// import HourlyVisitsChart from '@/components/HourlyVisitsChart'
// import PopularTableBarChart from '@/components/PopularTableBarChart'
// import DayOfWeekVisitsChart from '@/components/DayOfWeekVisitsChart'
// import { RootState } from '@/lib/redux/store'
// import { getSafeDate } from '@/utils/getSafeDate'
// import { ProductItem, TransactionDoc } from '@/utils/interface'
// import { useCallback, useEffect, useState } from 'react'
// import { useSelector } from 'react-redux'
// import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'

// interface TransactionDetail extends TransactionDoc {
//   id: string
//   items: ProductItem[]
// }

// const Analysis = () => {
//   const [transactions, setTransactions] = useState<TransactionDetail[]>([])
//   const [averageDailyIncome, setAverageDailyIncome] = useState(0)
//   const { currentUser: user } = useSelector((state: RootState) => state.user)
//   const [showLanscapeAllert, setShowLanscapeAllert] = useState(false)

//   // Calculate date range (1 month ago)
//   const oneMonthAgo = new Date()
//   oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1)
//   oneMonthAgo.setHours(0, 0, 0, 0)

//   // Fetch transactions from API
//   const { data: allTransactions = [], isLoading } = useGetTransactionsQuery()

//   useEffect(() => {
//     if (setShowLanscapeAllert) {
//       setTimeout(() => {
//         setShowLanscapeAllert(false)
//       }, 3000)
//     }
//   }, [showLanscapeAllert])

//   const processTransactions = useCallback(() => {
//     if (!user || !allTransactions.length) return

//     try {
//       let fetchedTransactions = allTransactions
//         .map((doc) => ({
//           id: doc.id,
//           ...doc,
//         }))
//         // Filter by date (1 month ago)
//         .filter((trx) => {
//           const createdAt =
//             trx.createdAt instanceof Date
//               ? trx.createdAt
//               : new Date(getSafeDate(trx.createdAt))
//           return createdAt >= oneMonthAgo
//         })
//         // Filter by user if employee
//         .filter((trx) => {
//           if (user.role === 'admin') return true
//           return trx.createBy === user.name
//         })
//         // Filter out invalid transactions
//         .filter(
//           (trx) =>
//             trx.totalAmount !== null &&
//             trx.totalAmount !== undefined &&
//             trx.totalAmount !== 0
//         )
//         // Filter transactions with startTime and endTime
//         .filter((trx) => trx.startTime && trx.endTime) as TransactionDetail[]

//       // Filter based on daily transaction count
//       const transactionsByDate: Record<string, TransactionDetail[]> = {}
//       fetchedTransactions.forEach((trx) => {
//         const dateKey =
//           trx.createdAt instanceof Date
//             ? trx.createdAt.toLocaleDateString('id-ID')
//             : new Date(getSafeDate(trx.createdAt)).toLocaleDateString('id-ID')

//         if (!transactionsByDate[dateKey]) {
//           transactionsByDate[dateKey] = []
//         }
//         transactionsByDate[dateKey].push(trx)
//       })

//       const dailyTransactionCounts = Object.values(transactionsByDate).map(
//         (txs) => txs.length
//       )
//       const averageTransactionsPerDay =
//         dailyTransactionCounts.length > 0
//           ? dailyTransactionCounts.reduce((a, b) => a + b, 0) /
//             dailyTransactionCounts.length
//           : 0

//       const threshold = averageTransactionsPerDay * 0.5

//       // Filter transactions based on threshold
//       const validDates = Object.entries(transactionsByDate)
//         .filter(([, txs]) => txs.length >= threshold)
//         .map(([date]) => date)

//       fetchedTransactions = fetchedTransactions.filter((trx) => {
//         const dateKey =
//           trx.createdAt instanceof Date
//             ? trx.createdAt.toLocaleDateString('id-ID')
//             : new Date(getSafeDate(trx.createdAt)).toLocaleDateString('id-ID')
//         return validDates.includes(dateKey)
//       })

//       // Calculate average daily income
//       const incomeByDate: Record<string, number> = {}
//       fetchedTransactions.forEach((trx) => {
//         const dateKey =
//           trx.createdAt instanceof Date
//             ? trx.createdAt.toLocaleDateString('id-ID')
//             : new Date(getSafeDate(trx.createdAt)).toLocaleDateString('id-ID')
//         incomeByDate[dateKey] = (incomeByDate[dateKey] || 0) + trx.totalAmount
//       })

//       const dailyIncomes = Object.values(incomeByDate)
//       const avgIncome =
//         dailyIncomes.length > 0
//           ? dailyIncomes.reduce((a, b) => a + b, 0) / dailyIncomes.length
//           : 0

//       setAverageDailyIncome(avgIncome)
//       setTransactions(fetchedTransactions)
//     } catch (error) {
//       console.error('Error processing transactions: ', error)
//     }
//   }, [user, allTransactions, oneMonthAgo])

//   useEffect(() => {
//     processTransactions()
//   }, [processTransactions])

//   if (isLoading) {
//     return <div className="text-center text-xl">Loading analysis...</div>
//   }

//   return (
//     <div className="container mx-auto p-8">
//       {showLanscapeAllert && (
//         <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/50 p-8 text-center md:hidden landscape:hidden">
//           <div className="bg-secondary-dark rounded-xl p-8">
//             <h2 className="text-accent-silver mb-2 text-xl font-bold">
//               Putar Perangkat Anda
//             </h2>
//             <p className="text-gray-400">
//               Mohon gunakan mode landscape untuk melihat grafik dengan lebih
//               jelas.
//             </p>
//           </div>
//         </div>
//       )}

//       <h1 className="text-accent-silver mb-8 text-center text-2xl font-bold">
//         Analisis Transaksi Meja (1 Bulan Terakhir)
//       </h1>
//       <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
//         <DailyIncomeBarChart transactions={transactions} />
//         <HourlyVisitsChart transactions={transactions} />
//         <DayOfWeekVisitsChart transactions={transactions} />
//         <PopularTableBarChart
//           transactions={transactions}
//           transactionType="PS"
//         />
//         <PopularTableBarChart
//           transactions={transactions}
//           transactionType="vip1"
//         />
//         <PopularTableBarChart
//           transactions={transactions}
//           transactionType="vip2"
//         />
//       </div>
//     </div>
//   )
// }

// export default Analysis

import React from 'react'

const Analysis = () => {
  return <div>Analysis</div>
}

export default Analysis
