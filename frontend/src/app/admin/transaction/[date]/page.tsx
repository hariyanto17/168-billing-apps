'use client'

import Button from '@/components/button'
import { firestoreDb } from '@/config/firebase'
import { RootState } from '@/lib/redux/store'
import {
  ProductItem,
  ProductManagement,
  TransactionDoc,
} from '@/utils/interface'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  where,
} from 'firebase/firestore'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

interface TransactionDetail extends TransactionDoc {
  id: string
  items: ProductItem[]
}

const TransactionDetailsPage = () => {
  const params = useParams()
  const router = useRouter()
  const { currentUser: user } = useSelector((state: RootState) => state.user)

  const [transactions, setTransactions] = useState<TransactionDetail[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filterType, setFilterType] = useState<
    'all' | ProductManagement['type']
  >('all')

  const date = params.date as string

  const displayDate = useMemo(() => {
    if (!date) return ''
    const d = new Date(date)
    // Adjust for timezone offset to prevent date from changing
    const offset = d.getTimezoneOffset()
    const adjustedDate = new Date(d.getTime() + offset * 60 * 1000)
    return adjustedDate.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }, [date])

  const filteredTransactions = useMemo(() => {
    if (filterType === 'all') {
      return transactions
    }
    return transactions.filter((trx) => trx.transactionType === filterType)
  }, [transactions, filterType])

  useEffect(() => {
    if (!user || !date) return

    const fetchTransactions = async () => {
      setIsLoading(true)
      try {
        // Define the business day range based on the date parameter
        // Starts at 05:00 on the given date
        const startDate = new Date(`${date}T05:00:00`)

        // Ends at 04:59:59 on the next day (which is the same as < 05:00 on the next day)
        const endDate = new Date(startDate)
        endDate.setDate(startDate.getDate() + 1)

        const transactionsCollection = collection(firestoreDb, 'transactions')
        let transactionsQuery

        // Base query with date range and ordering
        const baseQueryConstraints = [
          where('createdAt', '>=', startDate),
          where('createdAt', '<', endDate),
          orderBy('createdAt', 'desc'),
        ]

        // If user is admin, fetch all data. Otherwise, filter by user ID.
        if (user.role === 'admin') {
          transactionsQuery = query(
            transactionsCollection,
            ...baseQueryConstraints
          )
        } else {
          transactionsQuery = query(
            transactionsCollection,
            where('createBy', '==', user.name),
            ...baseQueryConstraints
          )
        }

        const querySnapshot = await getDocs(transactionsQuery)
        const fetchedTransactions = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as TransactionDoc),
        })) as TransactionDetail[]
        setTransactions(fetchedTransactions)
      } catch (error) {
        console.error('Error fetching transaction details: ', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchTransactions()
  }, [user, date])

  const handleDeleteTransaction = async (transactionId: string) => {
    if (
      !window.confirm(
        'Apakah Anda yakin ingin menghapus transaksi ini? Tindakan ini tidak dapat dibatalkan.'
      )
    ) {
      return
    }

    try {
      const transactionRef = doc(firestoreDb, 'transactions', transactionId)
      await deleteDoc(transactionRef)
      // Remove the transaction from the local state to update the UI instantly
      setTransactions((prev) => prev.filter((trx) => trx.id !== transactionId))
    } catch (error) {
      console.error('Error deleting transaction: ', error)
    }
  }

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`
  }

  if (isLoading) {
    return (
      <div className="container mx-auto flex h-screen items-center justify-center py-8">
        <h1 className="text-accent-silver text-4xl font-bold">
          Memuat transaksi...
        </h1>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-8">
      <Button onClick={() => router.back()} className="text-accent-silver mb-8">
        &larr; Kembali ke Laporan
      </Button>
      <h1 className="text-accent-silver mb-2 text-center text-4xl font-bold">
        Detail Transaksi
      </h1>
      <p className="mb-8 text-center text-xl text-gray-400">{displayDate}</p>

      <div className="mb-8 flex justify-center space-x-4">
        <button
          onClick={() => setFilterType('all')}
          className={
            filterType === 'all'
              ? 'bg-primary-cta text-primary-cta border-accent-light text-accent-silver rounded-sm border p-1'
              : 'bg-secondary-dark text-accent-silver border-accent-silver rounded-sm border p-1'
          }
        >
          Semua
        </button>
        <button
          onClick={() => setFilterType('PS')}
          className={
            filterType === 'PS'
              ? 'bg-primary-cta text-primary-cta border-accent-light text-accent-silver rounded-sm border p-1'
              : 'bg-secondary-dark text-accent-silver border-accent-silver rounded-sm border p-1'
          }
        >
          PS
        </button>
        <button
          onClick={() => setFilterType('vip1')}
          className={
            filterType === 'vip1'
              ? 'bg-primary-cta text-primary-cta border-accent-light text-accent-silver rounded-sm border p-1'
              : 'bg-secondary-dark text-accent-silver border-accent-silver rounded-sm border p-1'
          }
        >
          VIP 1
        </button>
        <button
          onClick={() => setFilterType('vip2')}
          className={
            filterType === 'vip2'
              ? 'bg-primary-cta text-primary-cta border-accent-light text-accent-silver rounded-sm border p-1'
              : 'bg-secondary-dark text-accent-silver border-accent-silver rounded-sm border p-1'
          }
        >
          VIP 2
        </button>
      </div>

      {filteredTransactions.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredTransactions.map((trx) => (
            <div
              key={trx.id}
              className={`bg-secondary-dark flex flex-col justify-between rounded-lg p-6 shadow-lg transition-transform duration-200 hover:scale-105`}
            >
              <div>
                <div className="mb-4 flex items-start justify-between">
                  <span className="text-lg font-semibold text-gray-300">
                    {trx.createdAt.toDate().toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="text-accent-silver text-xl font-bold">
                    {formatCurrency(trx.totalAmount)}
                  </span>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Nomor Meja:</span>
                    <span className="font-medium text-gray-200">
                      {trx.transactionType === 'PS'
                        ? `${trx.transactionType} ${trx.tableNumber}`
                        : `${trx.transactionType} Meja ${trx.tableNumber}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Nama Customer:</span>
                    <span className="font-medium text-gray-200">
                      {trx.customerName || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Jam Mulai:</span>
                    <span className="font-medium text-gray-200">
                      {trx.startTime.toDate().toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Jam Berakhir:</span>
                    <span className="font-medium text-gray-200">
                      {trx.endTime.toDate().toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Metode Bayar:</span>
                    <span className="font-medium text-gray-200 uppercase">
                      {trx.paymentType}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-gray-700 pt-3">
                <div>
                  <span className="text-xs text-gray-400">Kasir: </span>
                  <span className="text-sm font-semibold text-gray-300">
                    {trx.createBy}
                  </span>
                </div>
                {user?.role === 'admin' && (
                  <button
                    onClick={() => handleDeleteTransaction(trx.id)}
                    className="rounded bg-red-600/20 px-2 py-1 text-xs font-semibold text-red-400 transition-colors hover:bg-red-600/40"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center rounded-lg bg-gray-800 text-center">
          <p className="text-xl text-gray-400">
            Tidak ada transaksi yang cocok dengan filter ini.
          </p>
        </div>
      )}
    </div>
  )
}

export default TransactionDetailsPage
