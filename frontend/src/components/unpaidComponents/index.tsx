'use client'

import { firestoreDb } from '@/config/firebase'
import {
  ProductItem,
  ProductManagement,
  TransactionDoc,
} from '@/utils/interface'
import { moneyFormat } from '@/utils/moneyFormat'
import { toDDMMYYYY, toYYYYMMDD } from '@/utils/toYYYYMMDD'
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore'
import React, { useEffect, useState } from 'react'
import PaymentOption from '../psRelaycard/paymentOption'
import Button from '../button'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import Input from '../input'

interface TransactionDetail extends TransactionDoc {
  id: string
  items: ProductItem[]
}
const Unpaid = () => {
  const [transactions, setTransactions] = useState<TransactionDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris'>('tunai')
  const [searchCustomer, setSearchCustomer] = useState('')
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()

  useEffect(() => {
    const fetchUnpaidTransactions = async () => {
      try {
        const transactionsCollection = collection(firestoreDb, 'transactions')
        const q = query(
          transactionsCollection,
          where('paymentType', '==', 'bb')
        )
        const querySnapshot = await getDocs(q)
        const fetchedTransactions = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as TransactionDoc),
        })) as TransactionDetail[]
        console.log('fetchedTransactions', fetchedTransactions)
        setTransactions(fetchedTransactions)
      } catch (error) {
        console.error('Error fetching unpaid transactions:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchUnpaidTransactions()
  }, [])

  const handlePayUnpaidTransaction = async (transactionId: string) => {
    try {
      const transactionRef = doc(firestoreDb, 'transactions', transactionId)
      await updateDoc(transactionRef, {
        paymentType: paymentMethod,
      })
      setTransactions((prev) => prev.filter((t) => t.id !== transactionId))
      showSuccessAlert('Berhasil memproses pembayaran')
    } catch (error) {
      showErrorAlert('Gagal memproses pembayaran')
      console.error('Error updating transaction payment type:', error)
    }
  }

  const filteredTransactions = transactions.filter((transaction) =>
    transaction.customerName
      ?.toLowerCase()
      .includes(searchCustomer.toLowerCase())
  )

  if (loading) {
    return <div className="text-white">Loading...</div>
  }

  return (
    <div>
      <Input
        placeholder="Cari Nama Customer"
        value={searchCustomer}
        onChange={(e) => setSearchCustomer(e.target.value)}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredTransactions.map((transaction) => (
          <div
            key={transaction.id}
            className="card flex flex-col justify-between rounded-lg bg-gray-800 p-4 shadow-md transition-all duration-300 hover:shadow-xl"
          >
            <div>
              <h3 className="mb-2 text-xl font-semibold text-white">
                {transaction.customerName || 'Unknown Customer'}
              </h3>
              <h3 className="mb-2 text-xl font-semibold text-white">
                Kasir:   {transaction.createBy || 'Unknown Customer'}
              </h3>
              <div className="mb-4 space-y-1 text-sm text-gray-300">
                <p>
                  Meja/Relay:{' '}
                  <span className="font-medium">{transaction.tableNumber}</span>
                </p>
                <p>
                  Tanggal :
                  <span className="font-medium">
                    {transaction.createdAt.toDate().toLocaleDateString('id-ID')}
                  </span>
                </p>

                <p>
                  Tipe:{' '}
                  <span className="font-medium">
                    {transaction.transactionType}
                  </span>
                </p>
                <p>
                  Tagihan:{' '}
                  <span className="font-medium">
                    {moneyFormat(transaction.totalAmount)}
                  </span>
                </p>
              </div>
              <div className="flex flex-col gap-3">
                <PaymentOption
                  paymentMethod={paymentMethod}
                  setPaymentMethod={setPaymentMethod}
                  type={'PS'}
                />
                <Button
                  onClick={() => handlePayUnpaidTransaction(transaction.id)}
                >
                  Bayar
                </Button>
              </div>
            </div>
          </div>
        ))}
        {transactions.length === 0 && (
          <div className="col-span-full text-center text-gray-400">
            Tidak ada transaksi belum bayar.
          </div>
        )}
      </div>
    </div>
  )
}

export default Unpaid
