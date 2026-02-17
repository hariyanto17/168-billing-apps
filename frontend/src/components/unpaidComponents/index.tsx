// 'use client'

// import { transactionService } from '@/services/transactionService'
// import { useAppDispatch } from '@/hooks/useAppDispatch'
// import { ProductItem, TransactionDoc } from '@/utils/interface'
// import { moneyFormat } from '@/utils/moneyFormat'
// import { useCallback, useEffect, useState } from 'react'
// import Button from '../button'
// import Input from '../input'
// import { getSafeDate } from '@/utils/getSafeDate'
// import PaymentOption from '../paymentOption'

// interface TransactionDetail extends TransactionDoc {
//   id: string
//   items: ProductItem[]
// }

// const UnpaidCard = ({
//   transaction,
//   onSuccess,
// }: {
//   transaction: TransactionDetail
//   onSuccess: (id: string) => void
// }) => {
//   const { showErrorAlert, showSuccessAlert } = useAppDispatch()
//   const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris' | 'bb'>(
//     'tunai'
//   )
//   const [isSplitPayment, setIsSplitPayment] = useState(false)
//   const [splitPayments, setSplitPayments] = useState<
//     { amount: string; method: 'tunai' | 'qris' | 'bb' }[]
//   >([{ amount: '', method: 'tunai' }])
//   const [customerName, setCustomerName] = useState(transaction.customerName)

//   console.log('transaction', transaction)

//   const addSplitRow = () => {
//     setSplitPayments([...splitPayments, { amount: '', method: 'tunai' }])
//   }

//   const removeSplitRow = (index: number) => {
//     const newSplits = [...splitPayments]
//     newSplits.splice(index, 1)
//     setSplitPayments(newSplits)
//   }

//   const updateSplitRow = (
//     index: number,
//     field: 'amount' | 'method',
//     value: string
//   ) => {
//     const newSplits = [...splitPayments]
//     if (field === 'amount') {
//       newSplits[index].amount = value
//     } else {
//       newSplits[index].method = value as 'tunai' | 'qris' | 'bb'
//     }
//     setSplitPayments(newSplits)
//   }

//   const handlePay = async () => {
//     if (isSplitPayment) {
//       const totalSplit = splitPayments.reduce(
//         (acc, curr) => acc + (Number(curr.amount) || 0),
//         0
//       )

//       if (totalSplit !== transaction.totalAmount) {
//         return showErrorAlert(
//           `Total pembayaran tidak sesuai. Selisih: ${moneyFormat(
//             transaction.totalAmount - totalSplit
//           )}`
//         )
//       }

//       try {
//         // Split payment logic - Firestore only for now (complex)
//         const txRef = doc(firestoreDb, 'transactions', transaction.id)
//         const txSnap = await getDoc(txRef)

//         if (txSnap.exists()) {
//           const originalData = txSnap.data()

//           // Helper to safely get milliseconds
//           const getMillis = (val: any) => {
//             if (val && typeof val.toMillis === 'function') return val.toMillis()
//             if (val && typeof val.toDate === 'function')
//               return val.toDate().getTime()
//             if (val instanceof Date) return val.getTime()
//             if (typeof val === 'number') return val
//             return 0
//           }

//           const startMillis = getMillis(originalData.startTime)
//           const endMillis = getMillis(originalData.endTime)
//           const totalDuration = endMillis - startMillis
//           let currentStartMillis = startMillis

//           for (let i = 0; i < splitPayments.length; i++) {
//             const split = splitPayments[i]
//             const splitAmount = Number(split.amount)
//             const ratio = splitAmount / transaction.totalAmount
//             const splitDuration = Math.round(totalDuration * ratio)
//             const splitEndMillis = currentStartMillis + splitDuration

//             const newStartTime = new Date(currentStartMillis)
//             const newEndTime = new Date(splitEndMillis)

//             if (i === 0) {
//               await updateDoc(txRef, {
//                 totalAmount: splitAmount,
//                 paymentType: split.method,
//                 startTime: newStartTime,
//                 endTime: newEndTime,
//                 note: 'Split payment (1)',
//               })
//             } else {
//               await addDoc(collection(firestoreDb, 'transactions'), {
//                 ...originalData,
//                 totalAmount: splitAmount,
//                 paymentType: split.method,
//                 startTime: newStartTime,
//                 endTime: newEndTime,
//                 note: `Split payment (${i + 1})`,
//                 relatedTransactionId: transaction.id,
//               })
//             }
//             currentStartMillis = splitEndMillis
//           }
//         }
//         showSuccessAlert('Pembayaran split berhasil')
//         onSuccess(transaction.id)
//       } catch (error) {
//         console.error('Error split payment:', error)
//         showErrorAlert('Gagal memproses pembayaran split')
//       }
//     } else {
//       try {
//         await transactionService.updateTransactionPayment(transaction.id, {
//           paymentType: paymentMethod,
//         })
//         showSuccessAlert('Berhasil memproses pembayaran')
//         onSuccess(transaction.id)
//       } catch (error) {
//         showErrorAlert('Gagal memproses pembayaran')
//         console.error('Error updating transaction payment type:', error)
//       }
//     }
//   }

//   const handleUpdateCustomerName = useCallback(async () => {
//     try {
//       await transactionService.updateTransactionPayment(transaction.id, {
//         customerName: customerName,
//       })
//       showSuccessAlert('Nama customer berhasil diperbarui')
//     } catch (error) {
//       showErrorAlert('Gagal memperbarui nama customer')
//     }
//   }, [transaction.id, customerName, showErrorAlert, showSuccessAlert])

//   // Helper for date display
//   const getDisplayDate = (dateVal: any) => {
//     if (!dateVal) return '-'
//     if (typeof dateVal.toDate === 'function') {
//       return dateVal.toDate().toLocaleDateString('id-ID')
//     }
//     return new Date(dateVal).toLocaleDateString('id-ID')
//   }

//   return (
//     <div className="card flex flex-col justify-between rounded-lg bg-gray-800 p-4 shadow-md transition-all duration-300 hover:shadow-xl">
//       <div>
//         <div className="flex flex-col gap-2">
//           <Input
//             placeholder="Cari Nama Customer"
//             label="Nama customer"
//             value={customerName}
//             onChange={(e) => setCustomerName(e.target.value)}
//             extraContainerClasses="w-full"
//           />
//           <Button
//             extraClasses="max-h-11  text-sm max-w-full"
//             onClick={handleUpdateCustomerName}
//           >
//             Perbarui Nama customer
//           </Button>
//         </div>

//         <h3 className="mb-2 text-xl font-semibold text-white">
//           Kasir: {transaction.createBy || 'Unknown Customer'}
//         </h3>
//         <div className="mb-4 space-y-1 text-sm text-gray-300">
//           <p>
//             Meja/Relay:{' '}
//             <span className="font-medium">{transaction.tableNumber}</span>
//           </p>
//           <p>
//             Tanggal :
//             <span className="font-medium">
//               {getDisplayDate(transaction.createdAt)}
//             </span>
//           </p>
//           <p>
//             Jam Mulai :
//             <span className="font-medium">
//               {getSafeDate(transaction.startTime).toLocaleTimeString('id-ID', {
//                 hour: '2-digit',
//                 minute: '2-digit',
//               })}
//             </span>
//           </p>
//           <p>
//             Jam Selesai :
//             <span className="font-medium">
//               {getSafeDate(transaction.endTime).toLocaleTimeString('id-ID', {
//                 hour: '2-digit',
//                 minute: '2-digit',
//               })}
//             </span>
//           </p>

//           <p>
//             Tipe:{' '}
//             <span className="font-medium">{transaction.transactionType}</span>
//           </p>
//           <p>
//             Tagihan:{' '}
//             <span className="font-medium">
//               {moneyFormat(transaction.totalAmount)}
//             </span>
//           </p>
//         </div>

//         <div className="mb-2 flex gap-2">
//           <button
//             onClick={() => setIsSplitPayment(false)}
//             className={`flex-1 rounded p-1 text-xs ${
//               !isSplitPayment
//                 ? 'bg-blue-600 text-white'
//                 : 'bg-gray-700 text-gray-300'
//             }`}
//           >
//             Full Payment
//           </button>
//           <button
//             onClick={() => {
//               setIsSplitPayment(true)
//               if (
//                 splitPayments.length === 1 &&
//                 splitPayments[0].amount === ''
//               ) {
//                 setSplitPayments([
//                   {
//                     amount: transaction.totalAmount.toString(),
//                     method: 'tunai',
//                   },
//                 ])
//               }
//             }}
//             className={`flex-1 rounded p-1 text-xs ${
//               isSplitPayment
//                 ? 'bg-blue-600 text-white'
//                 : 'bg-gray-700 text-gray-300'
//             }`}
//           >
//             Split Payment
//           </button>
//         </div>

//         <div className="flex flex-col gap-3">
//           {isSplitPayment ? (
//             <div className="mb-2 flex flex-col gap-2">
//               {splitPayments.map((split, idx) => (
//                 <div key={idx} className="flex flex-col gap-1">
//                   <Input
//                     type="number"
//                     placeholder="Rp"
//                     value={split.amount}
//                     onChange={(e) =>
//                       updateSplitRow(idx, 'amount', e.target.value)
//                     }
//                   />
//                   <PaymentOption
//                     paymentMethod={split.method}
//                     setPaymentMethod={(val: any) =>
//                       updateSplitRow(idx, 'method', val)
//                     }
//                     type={transaction.transactionType}
//                   />
//                   {splitPayments.length > 1 && (
//                     <button
//                       onClick={() => removeSplitRow(idx)}
//                       className="px-1 text-sm text-red-400 hover:text-red-300"
//                     >
//                       ✕ Hapus
//                     </button>
//                   )}
//                 </div>
//               ))}
//               <div className="flex justify-between text-xs text-gray-300">
//                 <button
//                   onClick={addSplitRow}
//                   className="text-blue-400 hover:text-blue-300"
//                 >
//                   + Tambah
//                 </button>
//                 <span
//                   className={
//                     splitPayments.reduce(
//                       (a, b) => a + (Number(b.amount) || 0),
//                       0
//                     ) === transaction.totalAmount
//                       ? 'text-green-400'
//                       : 'text-red-400'
//                   }
//                 >
//                   Total:{' '}
//                   {moneyFormat(
//                     splitPayments.reduce(
//                       (a, b) => a + (Number(b.amount) || 0),
//                       0
//                     )
//                   )}
//                 </span>
//               </div>
//             </div>
//           ) : (
//             <PaymentOption
//               paymentMethod={paymentMethod}
//               setPaymentMethod={setPaymentMethod}
//               type={transaction.transactionType}
//             />
//           )}
//           <Button onClick={handlePay}>Bayar</Button>
//         </div>
//       </div>
//     </div>
//   )
// }

// const Unpaid = () => {
//   const [transactions, setTransactions] = useState<TransactionDetail[]>([])
//   const [loading, setLoading] = useState(true)
//   const [searchCustomer, setSearchCustomer] = useState('')

//   useEffect(() => {
//     const fetchUnpaidTransactions = async () => {
//       try {
//         // Fetch unpaid transactions from VIP-1 API
//         const allTransactions = await transactionService.getUnpaidTransactions()

//         const fetchedTransactions = allTransactions.map((tx) => ({
//           id: tx.id,
//           ...tx,
//           items: [], // Products not supported in current backend
//         })) as TransactionDetail[]

//         // Sort by createdAt in descending order (newest first)
//         fetchedTransactions.sort((a, b) => {
//           const dateA = new Date(a.createdAt).getTime()
//           const dateB = new Date(b.createdAt).getTime()
//           return dateB - dateA
//         })

//         setTransactions(fetchedTransactions)
//       } catch (error) {
//         console.error('Error fetching unpaid transactions:', error)
//       } finally {
//         setLoading(false)
//       }
//     }

//     fetchUnpaidTransactions()
//   }, [])

//   const handlePaymentSuccess = (transactionId: string) => {
//     setTransactions((prev) => prev.filter((t) => t.id !== transactionId))
//   }

//   // Helper for date display
//   const getDisplayDate = (dateVal: any) => {
//     if (!dateVal) return '-'
//     if (typeof dateVal.toDate === 'function') {
//       return dateVal.toDate().toLocaleDateString('id-ID', {
//         weekday: 'long',
//         year: 'numeric',
//         month: 'long',
//         day: 'numeric',
//       })
//     }
//     return new Date(dateVal).toLocaleDateString('id-ID', {
//       weekday: 'long',
//       year: 'numeric',
//       month: 'long',
//       day: 'numeric',
//     })
//   }

//   const filteredTransactions = transactions.filter((transaction) =>
//     transaction.customerName
//       ?.toLowerCase()
//       .includes(searchCustomer.toLowerCase())
//   )

//   // Group transactions by date
//   const groupedByDate = filteredTransactions.reduce(
//     (acc, transaction) => {
//       const date =
//         transaction.createdAt instanceof Date
//           ? transaction.createdAt.toLocaleDateString('id-ID')
//           : new Date(getSafeDate(transaction.createdAt)).toLocaleDateString(
//               'id-ID',
//               {
//                 month: 'long',
//                 day: 'numeric',
//                 year: 'numeric',
//               }
//             )

//       if (!acc[date]) {
//         acc[date] = []
//       }
//       acc[date].push(transaction)
//       return acc
//     },
//     {} as Record<string, TransactionDetail[]>
//   )

//   const sortedDates = Object.keys(groupedByDate).sort((a, b) => {
//     const dateA = new Date(a)
//     const dateB = new Date(b)
//     return dateB.getTime() - dateA.getTime()
//   })

//   if (loading) {
//     return <div className="text-white">Loading...</div>
//   }

//   return (
//     <div>
//       <Input
//         placeholder="Cari Nama Customer"
//         value={searchCustomer}
//         onChange={(e) => setSearchCustomer(e.target.value)}
//       />
//       {sortedDates.map((date) => (
//         <div key={date} className="mb-6">
//           <h2 className="mb-4 text-lg font-semibold text-white">{date}</h2>
//           <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
//             {groupedByDate[date].map((transaction) => (
//               <UnpaidCard
//                 key={transaction.id}
//                 transaction={transaction}
//                 onSuccess={handlePaymentSuccess}
//               />
//             ))}
//           </div>
//         </div>
//       ))}
//       {transactions.length === 0 && (
//         <div className="col-span-full text-center text-gray-400">
//           Tidak ada transaksi belum bayar.
//         </div>
//       )}
//     </div>
//   )
// }

// export default Unpaid

import React from 'react'

const Unpaid = () => {
  return <div>Unpaid</div>
}

export default Unpaid
