// 'use client'

// import Button from '@/components/button'
// import { RootState } from '@/lib/redux/store'
// import { ProductItem, TransactionDoc } from '@/utils/interface'
// import { useParams, useRouter } from 'next/navigation'
// import { useEffect, useMemo, useState } from 'react'
// import { useSelector } from 'react-redux'
// import Modal from '@/components/modal'
// import { getSafeDate } from '@/utils/getSafeDate'
// import FilterButton from '@/components/filterButton'
// import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
// import { Table } from '@/lib/redux/api/tablesApi'

// interface TransactionDetail extends TransactionDoc {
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
//   const [filterType, setFilterType] = useState<Table['type'][]>([
//     'vip1',
//     'vip2',
//     'ps',
//   ])
//   const [filterCreator, setFilterCreator] = useState<string>('all')

//   const date = params.date as string

//   // Fetch all transactions from API
//   const { data, isLoading } = useGetTransactionsQuery()

//   const allTransactions = useMemo(() => data?.data || [], [data])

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
//     if (filterType.length > 0 && filterType.length < 3) {
//       result = result.filter((trx) =>
//         filterType.includes(trx.transactionType as Table['type'])
//       )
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
//     if (!user || !date || !allTransactions.length) return

//     try {
//       // Define the business day range based on the date parameter
//       // Starts at 05:00 on the given date
//       const startDate = new Date(`${date}T05:00:00`)

//       // Ends at 04:59:59 on the next day
//       const endDate = new Date(startDate)
//       endDate.setDate(startDate.getDate() + 1)

//       // Filter transactions from API data
//       let filteredData = allTransactions
//         .map((doc) => ({
//           id: doc.id,
//           ...doc,
//         }))
//         .filter((trx) => {
//           const createdAt =
//             trx.createdAt instanceof Date
//               ? trx.createdAt
//               : new Date(getSafeDate(trx.createdAt))
//           return createdAt >= startDate && createdAt < endDate
//         }) as TransactionDetail[]

//       // Filter by user if not admin
//       if (user.role !== 'admin') {
//         filteredData = filteredData.filter((trx) => trx.createBy === user.name)
//       }

//       setTransactions(filteredData)
//     } catch (error) {
//       console.error('Error processing transaction details: ', error)
//     }
//   }, [user, date, allTransactions])

//   const handleDeleteTransaction = async (transactionId: string) => {
//     if (
//       !window.confirm(
//         'Apakah Anda yakin ingin menghapus transaksi ini? Tindakan ini tidak dapat dibatalkan.'
//       )
//     ) {
//       return
//     }

//     try {
//       // Note: You'll need to add a delete mutation to transactionApi.ts
//       // For now, just remove from local state
//       setTransactions((prev) => prev.filter((trx) => trx.id !== transactionId))
//       console.warn('Delete transaction API not implemented yet')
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
//                       {trx.transactionType === 'PS'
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
//             onClick={() => setFilterType(['vip1', 'vip2', 'ps'])}
//             active={filterType.length === 3}
//           >
//             Semua
//           </FilterButton>
//           <FilterButton
//             onClick={() => {
//               setFilterType((prev) =>
//                 prev.includes('ps')
//                   ? prev.filter((t) => t !== 'ps')
//                   : [...prev, 'ps']
//               )
//             }}
//             active={filterType.includes('ps')}
//           >
//             PS
//           </FilterButton>
//           <FilterButton
//             onClick={() => {
//               setFilterType((prev) =>
//                 prev.includes('vip1')
//                   ? prev.filter((t) => t !== 'vip1')
//                   : [...prev, 'vip1']
//               )
//             }}
//             active={filterType.includes('vip1')}
//           >
//             VIP 1
//           </FilterButton>
//           <FilterButton
//             onClick={() => {
//               setFilterType((prev) =>
//                 prev.includes('vip2')
//                   ? prev.filter((t) => t !== 'vip2')
//                   : [...prev, 'vip2']
//               )
//             }}
//             active={filterType.includes('vip2')}
//           >
//             VIP 2
//           </FilterButton>
//         </div>

//         <h3 className="text-accent-silver mb-4 text-sm font-medium">
//           FIlter berdasarkan Kasir
//         </h3>

//         {creators.length > 0 && (
//           <div className="mb-8 flex flex-wrap gap-2">
//             <FilterButton
//               onClick={() => setFilterCreator('all')}
//               active={filterCreator === 'all'}
//             >
//               Semua Kasir
//             </FilterButton>
//             {creators.map((creator) => (
//               <FilterButton
//                 key={creator}
//                 onClick={() => setFilterCreator(creator)}
//                 active={filterCreator === creator}
//               >
//                 {creator}
//               </FilterButton>
//             ))}
//           </div>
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
