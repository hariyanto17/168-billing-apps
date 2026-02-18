// 'use client'

// import Button from '@/components/button'
// import { transactionService } from '@/services/transactionService'
// import { RootState } from '@/lib/redux/store'
// import { useParams, useRouter } from 'next/navigation'
// import { useEffect, useMemo, useState } from 'react'
// import { useSelector } from 'react-redux'
// import FilterButton from './filterButton'
// import Modal from '@/components/modal'
// import { getSafeDate } from '@shared-utils/getSafeDate'
// import { Transaction } from '@shared-types/index'

// interface TransactionDetail extends Transaction {
//   id: string
//   items: ProductItem[]
// }

// const TransactionDetailsPage = () => {
//   const params = useParams()
//   const router = useRouter()
//   const { currentUser: user } = useSelector((state: RootState) => state.user)
//   const [showFilter, setShowFilter] = useState(false)
//   const [filterPaymentType, setFilterPaymentType] = useState<string>('')
//   const [transactions, setTransactions] = useState<TransactionDetail[]>([])
//   const [isLoading, setIsLoading] = useState(true)
//   const [filterType, setFilterType] = useState<'all' | Table['type']>('all')
//   const [filterCreator, setFilterCreator] = useState<string>('all')

//   const date = params.date as string

//   const displayDate = useMemo(() => {
//     if (!date) return ''
//     const d = new Date(date)
//     // Adjust for timezone offset to prevent date from changing
//     const offset = d.getTimezoneOffset()
//     const adjustedDate = new Date(d.getTime() + offset * 60 * 1000)
//     return adjustedDate.toLocaleDateString('id-ID', {
//       weekday: 'long',
//       year: 'numeric',
//       month: 'long',
//       day: 'numeric',
//     })
//   }, [date])

//   const creators = useMemo(() => {
//     const uniqueCreators = new Set(transactions.map((trx) => trx.createBy))
//     return Array.from(uniqueCreators).filter(Boolean).sort()
//   }, [transactions])

//   const filteredTransactions = useMemo(() => {
//     let result = transactions
//     if (filterType !== 'all') {
//       result = result.filter((trx) => trx.transactionType === filterType)
//     }
//     if (filterCreator !== 'all') {
//       result = result.filter((trx) => trx.createBy === filterCreator)
//     }

//     if (filterPaymentType) {
//       result = result.filter((trx) => trx.paymentType === filterPaymentType)
//     }
//     return result.filter((trx) => trx.relatedTransactionId === undefined)
//   }, [transactions, filterType, filterCreator, filterPaymentType])

//   const totalAmount = useMemo(() => {
//     return filteredTransactions.reduce(
//       (acc, curr) => acc + (curr.totalAmount || 0),
//       0
//     )
//   }, [filteredTransactions])

//   const totalByPaymentType = useMemo(() => {
//     return filteredTransactions.reduce(
//       (acc, curr) => {
//         const type = curr.paymentType
//         if (type) {
//           acc[type] = (acc[type] || 0) + (curr.totalAmount || 0)
//         }
//         return acc
//       },
//       {} as Record<string, number>
//     )
//   }, [filteredTransactions])

//   useEffect(() => {
//     if (!user || !date) return

//     const fetchTransactions = async () => {
//       setIsLoading(true)
//       try {
//         // Define the business day range based on the date parameter
//         // Starts at 05:00 on the given date
//         const startDate = new Date(`${date}T05:00:00`)

//         // Ends at 04:59:59 on the next day (which is the same as < 05:00 on the next day)
//         const endDate = new Date(startDate)
//         endDate.setDate(startDate.getDate() + 1)

//         // Fetch all transactions from VIP-1 API
//         const allTransactions = await transactionService.getAllTransactions()

//         // Filter transactions by date range and user
//         let filteredTransactions = allTransactions.filter((tx) => {
//           const txDate = new Date(tx.createdAt)
//           return txDate >= startDate && txDate < endDate
//         })

//         // If user is not admin, filter by user name
//         if (user.role !== 'admin') {
//           filteredTransactions = filteredTransactions.filter(
//             (tx) => tx.createBy === user.name
//           )
//         }

//         // Sort by createdAt descending
//         filteredTransactions.sort(
//           (a, b) =>
//             new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
//         )

//         const fetchedTransactions = filteredTransactions.map(
//           (tx) =>
//             ({
//               id: tx.id,
//               ...tx,
//               items: [], // Products not supported in current backend
//             }) as unknown
//         ) as TransactionDetail[]

//         setTransactions(fetchedTransactions)
//       } catch (error) {
//         console.error('Error fetching transaction details: ', error)
//       } finally {
//         setIsLoading(false)
//       }
//     }

//     fetchTransactions()
//   }, [user, date])

//   const handleDeleteTransaction = async (transactionId: string) => {
//     try {
//       // TODO: Add delete transaction endpoint to backend
//       // await transactionService.deleteTransaction(transactionId)
//       // Remove the transaction from the local state to update the UI instantly
//       setTransactions((prev) => prev.filter((trx) => trx.id !== transactionId))
//     } catch (error) {
//       console.error('Error deleting transaction: ', error)
//     }
//   }

//   const formatCurrency = (amount: number) => {
//     return `Rp ${amount.toLocaleString('id-ID')}`
//   }

//   if (isLoading) {
//     return (
//       <div className="container mx-auto flex h-screen items-center justify-center py-8">
//         <h1 className="text-accent-silver text-4xl font-bold">
//           Memuat transaksi...
//         </h1>
//       </div>
//     )
//   }

//   return (
//     <div className="container mx-auto py-8">
//       <Button onClick={() => router.back()} className="text-accent-silver mb-8">
//         &larr; Kembali ke Laporan
//       </Button>
//       <h1 className="text-accent-silver mb-2 text-center text-4xl font-bold">
//         Detail Transaksi
//       </h1>
//       <p className="mb-8 text-center text-xl text-gray-400">{displayDate}</p>

//       <div className="mb-8 text-center">
//         <p className="text-gray-400">
//           Total Transaksi ({filteredTransactions.length})
//         </p>
//         <p className="text-accent-silver text-3xl font-bold">
//           {formatCurrency(totalAmount)}
//         </p>
//         <div className="mt-2 flex justify-center gap-4">
//           {Object.entries(totalByPaymentType).map(([type, amount]) => (
//             <p key={type} className="flex flex-col text-sm text-gray-400">
//               <span className="uppercase">{type}:</span>{' '}
//               <span className="font-semibold text-gray-200">
//                 {formatCurrency(amount)}
//               </span>
//             </p>
//           ))}
//         </div>
//       </div>

//       {filteredTransactions.length > 0 ? (
//         <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
//           {filteredTransactions.map((trx) => (
//             <div
//               key={trx.id}
//               className={`bg-secondary-dark flex flex-col justify-between rounded-lg p-6 shadow-lg transition-transform duration-200 hover:scale-105`}
//             >
//               <div>
//                 <div className="mb-4 flex items-start justify-between">
//                   <span className="text-lg font-semibold text-gray-300">
//                     {getSafeDate(trx.createdAt).toLocaleTimeString('id-ID', {
//                       hour: '2-digit',
//                       minute: '2-digit',
//                     })}
//                   </span>
//                   <span className="text-accent-silver text-xl font-bold">
//                     {formatCurrency(trx.totalAmount)}
//                   </span>
//                 </div>
//                 <div className="space-y-2 text-sm">
//                   <div className="flex justify-between">
//                     <span className="text-gray-400">Nomor Meja:</span>
//                     <span className="font-medium text-gray-200">
//                       {trx.transactionType === 'ps'
//                         ? `${trx.transactionType} ${trx.tableNumber}`
//                         : `${trx.transactionType} Meja ${trx.switch}`}
//                     </span>
//                   </div>
//                   <div className="flex justify-between">
//                     <span className="text-gray-400">Nama Customer:</span>
//                     <span className="font-medium text-gray-200">
//                       {trx.customerName || '-'}
//                     </span>
//                   </div>
//                   <div className="flex justify-between">
//                     <span className="text-gray-400">Jam Mulai:</span>
//                     <span className="font-medium text-gray-200">
//                       {getSafeDate(trx.startTime).toLocaleTimeString('id-ID', {
//                         hour: '2-digit',
//                         minute: '2-digit',
//                       })}
//                     </span>
//                   </div>
//                   <div className="flex justify-between">
//                     <span className="text-gray-400">Jam Berakhir:</span>
//                     <span className="font-medium text-gray-200">
//                       {getSafeDate(trx.endTime).toLocaleTimeString('id-ID', {
//                         hour: '2-digit',
//                         minute: '2-digit',
//                       })}
//                     </span>
//                   </div>
//                   <div className="flex justify-between">
//                     <span className="text-gray-400">Metode Bayar:</span>
//                     <span className="font-medium text-gray-200 uppercase">
//                       {trx.paymentType}
//                     </span>
//                   </div>
//                   <div className="flex justify-between">
//                     <span className="text-gray-400">Split Payment:</span>
//                     <span className="font-medium text-gray-200 uppercase">
//                       {transactions
//                         .filter((t) => t.relatedTransactionId === trx.id)
//                         .map((transaction) => (
//                           <span key={transaction.id}>
//                             {transaction.paymentType} -{' '}
//                             {formatCurrency(transaction.totalAmount)}
//                           </span>
//                         ))}
//                     </span>
//                   </div>
//                 </div>
//               </div>
//               <div className="mt-4 flex items-center justify-between border-t border-gray-700 pt-3">
//                 <div>
//                   <span className="text-xs text-gray-400">Kasir: </span>
//                   <span className="text-sm font-semibold text-gray-300">
//                     {trx.createBy}
//                   </span>
//                 </div>
//                 {user?.role === 'admin' && (
//                   <button
//                     onClick={() => handleDeleteTransaction(trx.id)}
//                     className="rounded bg-red-600/20 px-2 py-1 text-xs font-semibold text-red-400 transition-colors hover:bg-red-600/40"
//                   >
//                     Delete
//                   </button>
//                 )}
//               </div>
//             </div>
//           ))}
//         </div>
//       ) : (
//         <div className="flex h-64 items-center justify-center rounded-lg bg-gray-800 text-center">
//           <p className="text-xl text-gray-400">
//             Tidak ada transaksi yang cocok dengan filter ini.
//           </p>
//         </div>
//       )}

//       <button
//         className="text-accent-silver fixed right-8 bottom-8 rounded-md border border-purple-800 px-4 py-2 font-bold"
//         onClick={() => setShowFilter(true)}
//       >
//         Filter
//       </button>

//       <Modal
//         show={showFilter}
//         onClose={() => setShowFilter(false)}
//         extraClasses="flex flex-col flex-1 h-full"
//       >
//         <h2 className="text-md text-accent-silver mb-4 font-semibold">
//           Filter data transaksi
//         </h2>

//         <h3 className="text-accent-silver mb-4 text-sm font-medium">
//           FIlter berdasarkan tempat
//         </h3>

//         <div className="mb-4 flex space-x-4">
//           <FilterButton
//             onClick={() => setFilterType('all')}
//             active={filterType === 'all'}
//           >
//             Semua
//           </FilterButton>
//           <FilterButton
//             onClick={() => setFilterType('ps')}
//             active={filterType === 'ps'}
//           >
//             PS
//           </FilterButton>
//           <FilterButton
//             onClick={() => setFilterType('vip1')}
//             active={filterType === 'vip1'}
//           >
//             VIP 1
//           </FilterButton>
//           <FilterButton
//             onClick={() => setFilterType('vip2')}
//             active={filterType === 'vip2'}
//           >
//             VIP 2
//           </FilterButton>
//         </div>

//         {user?.role === 'admin' && (
//           <>
//             <h3 className="text-accent-silver mb-4 text-sm font-medium">
//               FIlter berdasarkan Kasir
//             </h3>

//             {creators.length > 0 && (
//               <div className="mb-8 flex flex-wrap gap-2">
//                 <FilterButton
//                   onClick={() => setFilterCreator('all')}
//                   active={filterCreator === 'all'}
//                 >
//                   Semua Kasir
//                 </FilterButton>
//                 {creators.map((creator) => (
//                   <FilterButton
//                     key={creator}
//                     onClick={() => setFilterCreator(creator)}
//                     active={filterCreator === creator}
//                   >
//                     {creator}
//                   </FilterButton>
//                 ))}
//               </div>
//             )}
//           </>
//         )}

//         <h3 className="text-accent-silver mb-4 text-sm font-medium">
//           FIlter berdasarkan transaction type
//         </h3>
//         <div className="mb-4 flex space-x-4">
//           <FilterButton
//             onClick={() => setFilterPaymentType('')}
//             active={filterPaymentType === ''}
//           >
//             Semua
//           </FilterButton>
//           {['tunai', 'qris', 'bb'].map((value) => (
//             <FilterButton
//               key={value}
//               onClick={() => setFilterPaymentType(value)}
//               active={filterPaymentType === value}
//             >
//               {value}
//             </FilterButton>
//           ))}
//         </div>
//         <div className="flex-1" />
//         <Button onClick={() => setShowFilter(false)}>Terapkan Filter</Button>
//       </Modal>
//     </div>
//   )
// }

// export default TransactionDetailsPage

import React from 'react'

const TransactionDetailsPage = () => {
  return <div>TransactionDetailsPage</div>
}

export default TransactionDetailsPage
