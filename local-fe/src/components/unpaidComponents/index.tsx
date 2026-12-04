'use client'

import Button from '@/components/button'

import { useState } from 'react'
import { PaymentMethodEnum } from '@/utils/interface'
import Input from '@/components/input'
import PaymentOption from '@/components/paymentOption'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  useGetUnpaidTransactionsQuery,
  useUpdateTransactionPaymentMutation,
  useProcessSplitPaymentMutation,
} from '@/lib/redux/api/transactionApi'
import { Transaction } from '@shared-types/transaction'

type UnpaidTransaction = Transaction

const UnpaidCard = ({
  transaction,
  onSuccess,
}: {
  transaction: UnpaidTransaction
  onSuccess: (id: string) => void
}) => {
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris' | 'bb'>(
    'tunai'
  )
  const [isSplitPayment, setIsSplitPayment] = useState(false)
  const [splitPayments, setSplitPayments] = useState<
    { amount: string; method: 'tunai' | 'qris' | 'bb' }[]
  >([{ amount: '', method: 'tunai' }])
  const [customerName, setCustomerName] = useState(
    transaction.customerName || ''
  )

  const [updatePayment, { isLoading: isUpdating }] =
    useUpdateTransactionPaymentMutation()
  const [processSplitPayment, { isLoading: isProcessingSplit }] =
    useProcessSplitPaymentMutation()

  const addSplitRow = () => {
    setSplitPayments([...splitPayments, { amount: '', method: 'tunai' }])
  }

  const removeSplitRow = (index: number) => {
    const newSplits = [...splitPayments]
    newSplits.splice(index, 1)
    setSplitPayments(newSplits)
  }

  const updateSplitRow = (
    index: number,
    field: 'amount' | 'method',
    value: string
  ) => {
    const newSplits = [...splitPayments]
    if (field === 'amount') {
      newSplits[index].amount = value
    } else {
      newSplits[index].method = value as PaymentMethodEnum
    }
    setSplitPayments(newSplits)
  }

  const handlePay = async () => {
    if (isSplitPayment) {
      // Calculate total
      const totalPaid = splitPayments.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      )

      // Validate total matches
      if (totalPaid !== transaction.totalAmount) {
        showErrorAlert(
          `Total pembayaran (${totalPaid}) tidak sama dengan tagihan (${transaction.totalAmount})`
        )
        return
      }

      // Filter out empty amounts
      const validPayments = splitPayments.filter(
        (p) => p.amount && Number(p.amount) > 0
      )

      if (validPayments.length === 0) {
        showErrorAlert('Masukkan jumlah pembayaran')
        return
      }

      try {
        await processSplitPayment({
          id: transaction.id,
          data: {
            payments: validPayments.map((p) => ({
              paymentType: p.method as 'tunai' | 'qris',
              amount: Number(p.amount),
            })),
            customerName: customerName,
          },
        }).unwrap()
        showSuccessAlert('Berhasil memproses pembayaran split')
        onSuccess(transaction.id)
      } catch (error) {
        showErrorAlert('Gagal memproses pembayaran split')
        console.error('Error processing split payment:', error)
      }
      return
    }

    if (paymentMethod === 'bb') {
      showErrorAlert('Pilih Tunai atau QRIS untuk memproses pembayaran')
      return
    }

    try {
      await updatePayment({
        id: transaction.id,
        data: {
          paymentType: paymentMethod,
          customerName: customerName,
        },
      }).unwrap()
      showSuccessAlert('Berhasil memproses pembayaran')
      onSuccess(transaction.id)
    } catch (error) {
      showErrorAlert('Gagal memproses pembayaran')
      console.error('Error updating transaction payment type:', error)
    }
  }

  const handleUpdateCustomerName = async () => {
    try {
      await updatePayment({
        id: transaction.id,
        data: {
          customerName: customerName,
        },
      }).unwrap()
      showSuccessAlert('Nama customer berhasil diperbarui')
    } catch (error) {
      showErrorAlert('Gagal memperbarui nama customer')
    }
  }

  // Helper for date display
  const getDisplayDate = (dateVal: Date | string) => {
    if (!dateVal) return '-'
    const date = new Date(dateVal)
    return date.toLocaleDateString('id-ID')
  }

  const formatTime = (dateVal: Date | string) => {
    if (!dateVal) return '-'
    const date = new Date(dateVal)
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount)
  }

  return (
    <div className="card flex flex-col justify-between rounded-lg bg-gray-800 p-4 shadow-md transition-all duration-300 hover:shadow-xl">
      <div>
        <div className="mb-4 flex flex-col gap-2">
          <Input
            placeholder="Cari Nama Customer"
            label="Nama customer"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            extraContainerClasses="w-full"
          />
          <Button
            extraClasses="max-h-11 text-sm max-w-full"
            onClick={handleUpdateCustomerName}
            disabled={isUpdating}
          >
            Perbarui Nama Customer
          </Button>
        </div>

        <h3 className="mb-2 text-xl font-semibold text-white">
          Kasir: {transaction.cashierName || 'Unknown'}
        </h3>
        <div className="mb-4 space-y-1 text-sm text-gray-300">
          <p>
            Meja/Relay:{' '}
            <span className="font-medium">{transaction.location}/{transaction.switch}</span>
          </p>
          <p>
            Tanggal :{' '}
            <span className="font-medium">
              {getDisplayDate(transaction.createdAt)}
            </span>
          </p>
          <p>
            Jam Mulai :{' '}
            <span className="font-medium">
              {formatTime(transaction.startTime)}
            </span>
          </p>
          <p>
            Jam Selesai :{' '}
            <span className="font-medium">
              {formatTime(transaction.endTime)}
            </span>
          </p>

          <p>
            Tipe: <span className="font-medium">{transaction.pricingType}</span>
          </p>
          <p>
            Tagihan:{' '}
            <span className="font-medium">
              {formatMoney(transaction.totalAmount)}
            </span>
          </p>
        </div>

        <div className="mb-2 flex gap-2">
          <button
            onClick={() => setIsSplitPayment(false)}
            className={`flex-1 rounded p-1 text-xs ${
              !isSplitPayment
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-300'
            }`}
          >
            Full Payment
          </button>
          <button
            onClick={() => {
              setIsSplitPayment(true)
              if (
                splitPayments.length === 1 &&
                splitPayments[0].amount === ''
              ) {
                setSplitPayments([
                  {
                    amount: transaction.totalAmount.toString(),
                    method: 'tunai',
                  },
                ])
              }
            }}
            className={`flex-1 rounded p-1 text-xs ${
              isSplitPayment
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-300'
            }`}
          >
            Split Payment
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {isSplitPayment ? (
            <div className="mb-2 flex flex-col gap-2">
              {splitPayments.map((split, idx) => (
                <div key={idx} className="flex flex-col gap-1">
                  <Input
                    type="number"
                    placeholder="Rp"
                    value={split.amount}
                    onChange={(e) =>
                      updateSplitRow(idx, 'amount', e.target.value)
                    }
                  />
                  <PaymentOption
                    paymentType={split.method}
                    setPaymentType={(val: PaymentMethodEnum) =>
                      updateSplitRow(idx, 'method', val)
                    }
                    type={transaction.location}
                  />
                  {splitPayments.length > 1 && (
                    <button
                      onClick={() => removeSplitRow(idx)}
                      className="px-1 text-sm text-red-400 hover:text-red-300"
                    >
                      ✕ Hapus
                    </button>
                  )}
                </div>
              ))}
              <div className="flex justify-between text-xs text-gray-300">
                <button
                  onClick={addSplitRow}
                  className="text-blue-400 hover:text-blue-300"
                >
                  + Tambah
                </button>
                <span
                  className={
                    splitPayments.reduce(
                      (a, b) => a + (Number(b.amount) || 0),
                      0
                    ) === transaction.totalAmount
                      ? 'text-green-400'
                      : 'text-red-400'
                  }
                >
                  Total:{' '}
                  {formatMoney(
                    splitPayments.reduce(
                      (a, b) => a + (Number(b.amount) || 0),
                      0
                    )
                  )}
                </span>
              </div>
            </div>
          ) : (
            <PaymentOption
              paymentType={paymentMethod}
              setPaymentType={setPaymentMethod}
              type={transaction.location}
            />
          )}
          <Button
            onClick={handlePay}
            disabled={isUpdating || isProcessingSplit}
          >
            {isUpdating || isProcessingSplit ? 'Memproses...' : 'Bayar'}
          </Button>
        </div>
      </div>
    </div>
  )
}

const Unpaid = () => {
  const [searchCustomer, setSearchCustomer] = useState('')

  // Fetch unpaid transactions from API
  const {
    data: transactionsData,
    isLoading,
    refetch,
  } = useGetUnpaidTransactionsQuery()

  // Handle the response properly - check for success status
  const transactions: UnpaidTransaction[] =
    transactionsData && 'data' in transactionsData ? transactionsData.data : []

  const handlePaymentSuccess = (_transactionId: string) => {
    // Refetch the unpaid transactions after successful payment
    refetch()
  }

  // Filter by customer name
  const filteredTransactions = transactions.filter((transaction) =>
    transaction.customerName
      ?.toLowerCase()
      .includes(searchCustomer.toLowerCase())
  )

  // Group transactions by date
  const groupedByDate = filteredTransactions.reduce(
    (acc, transaction) => {
      const date = new Date(transaction.createdAt).toLocaleDateString('id-ID', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })

      if (!acc[date]) {
        acc[date] = []
      }
      acc[date].push(transaction)
      return acc
    },
    {} as Record<string, UnpaidTransaction[]>
  )

  const sortedDates = Object.keys(groupedByDate).sort((a, b) => {
    const dateA = new Date(a)
    const dateB = new Date(b)
    return dateB.getTime() - dateA.getTime()
  })

  if (isLoading) {
    return (
      <div className="container mx-auto py-4 text-center text-white">
        Memuat data transaksi belum bayar...
      </div>
    )
  }

  return (
    <div className="container mx-auto py-4">
      <Input
        placeholder="Cari Nama Customer"
        value={searchCustomer}
        onChange={(e) => setSearchCustomer(e.target.value)}
        extraContainerClasses="mb-6"
      />
      {sortedDates.map((date) => (
        <div key={date} className="mb-6">
          <h2 className="mb-4 text-lg font-semibold text-white">{date}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {groupedByDate[date].map((transaction) => (
              <UnpaidCard
                key={transaction.id}
                transaction={transaction}
                onSuccess={handlePaymentSuccess}
              />
            ))}
          </div>
        </div>
      ))}
      {transactions.length === 0 && (
        <div className="col-span-full text-center text-gray-400">
          Tidak ada transaksi belum bayar.
        </div>
      )}
    </div>
  )
}

export type { UnpaidTransaction as UnpaidTransaction }

export default Unpaid
