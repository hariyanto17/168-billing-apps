'use client'

import Button from '@/components/button'

import { useState } from 'react'
import Input from '@/components/input'
import PaymentOption from '@/components/paymentOption'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  useGetOpenBillTransactionsQuery,
  usePrintOpenBillPreviewMutation,
  useUpdateTransactionPaymentMutation,
} from '@/lib/redux/api/transactionApi'
import {
  useGetProductOpenBillsQuery,
  usePrintProductBillPreviewMutation,
  usePayProductSaleMutation,
} from '@/lib/redux/api/productApi'
import { Transaction } from '@shared-types/transaction'

type OpenBillTransaction = Transaction

const OpenBillCard = ({
  transaction,
  onSuccess,
}: {
  transaction: OpenBillTransaction
  onSuccess: (id: string) => void
}) => {
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'transfer' | 'bb'>(
    'tunai'
  )
  const [customerName, setCustomerName] = useState(
    transaction.customerName || ''
  )

  const [updatePayment, { isLoading: isUpdating }] =
    useUpdateTransactionPaymentMutation()
  const [payProductSale, { isLoading: isPayingProduct }] =
    usePayProductSaleMutation()
  const [printOpenBillPreview, { isLoading: isPrintingOpenBill }] =
    usePrintOpenBillPreviewMutation()
  const [printProductBillPreview, { isLoading: isPrintingProductBill }] =
    usePrintProductBillPreviewMutation()

  const handlePrintPreview = async () => {
    try {
      if (transaction.transactionKind === 'product') {
        await printProductBillPreview(transaction.id).unwrap()
      } else {
        await printOpenBillPreview(transaction.id).unwrap()
      }
      showSuccessAlert('Bill sementara berhasil dicetak')
    } catch (error) {
      console.error('Error printing temporary bill:', error)
      showErrorAlert('Gagal mencetak bill sementara')
    }
  }

  const handlePay = async () => {
    if (paymentMethod === 'bb') {
      showErrorAlert('Pilih Tunai atau Transfer untuk memproses pembayaran')
      return
    }

    try {
      if (transaction.transactionKind === 'product') {
        await payProductSale({
          id: transaction.id,
          paymentType: paymentMethod,
        }).unwrap()
      } else {
        await updatePayment({
          id: transaction.id,
          data: {
            paymentType: paymentMethod,
            customerName: customerName,
          },
        }).unwrap()
      }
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
    } catch {
      showErrorAlert('Gagal memperbarui nama customer')
    }
  }
  const paymentIsUpdating = isUpdating || isPayingProduct
  const isPrinting = isPrintingOpenBill || isPrintingProductBill
  const isProductBill = transaction.transactionKind === 'product'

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
        {isProductBill ? (
          <p className="mb-4 text-sm text-gray-300">
            Customer: <span className="font-medium">{customerName || '-'}</span>
          </p>
        ) : (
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
              disabled={paymentIsUpdating || isPrinting}
            >
              Perbarui Nama Customer
            </Button>
          </div>
        )}

        <h3 className="mb-2 text-xl font-semibold text-white">
          Kasir: {transaction.cashierName || 'Unknown'}
        </h3>
        <div className="mb-4 space-y-1 text-sm text-gray-300">
          <p>
            {isProductBill ? 'Pesanan:' : 'Meja:'}{' '}
            <span className="font-medium">
              {isProductBill
                ? transaction.orderType === 'table'
                  ? `Meja ${transaction.switch}`
                  : transaction.orderType === 'courier'
                    ? 'Kurir (takeaway)'
                    : 'Cafe'
                : transaction.switch}
            </span>
          </p>
          <p>
            Tanggal :{' '}
            <span className="font-medium">
              {getDisplayDate(transaction.createdAt)}
            </span>
          </p>
          {!isProductBill && (
            <>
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
            </>
          )}

          {!isProductBill && (
            <p>
              Tipe: <span className="font-medium">{transaction.pricingType}</span>
            </p>
          )}
          <div className="space-y-1">
            {!isProductBill && (
              <p>
                Meja:{' '}
                <span className="font-medium">
                  {formatMoney(transaction.tableTotalAmount ?? transaction.totalAmount)}
                </span>
              </p>
            )}
            {isProductBill && transaction.items?.length ? (
              <div>
                <p className="font-medium">Produk:</p>
                {transaction.items.map((item) => (
                  <p key={item.productId} className="pl-2 text-xs">
                    {item.quantity}x {item.productName} - {formatMoney(item.lineTotal)}
                  </p>
                ))}
              </div>
            ) : null}
            {transaction.cafeItems?.length ? (
              <div>
                <p className="font-medium">Cafe:</p>
                {transaction.cafeItems.map((item) => (
                  <p key={item.id} className="pl-2 text-xs">
                    {item.quantity}x {item.productName} - {formatMoney(item.lineTotal)}
                  </p>
                ))}
                <p className="pl-2">
                  Subtotal Cafe:{' '}
                  <span className="font-medium">
                    {formatMoney(transaction.cafeTotalAmount ?? 0)}
                  </span>
                </p>
              </div>
            ) : null}
            <p>
              {isProductBill ? 'Tagihan produk:' : 'Tagihan:'}{' '}
              <span className="font-medium">
                {formatMoney(transaction.totalAmount)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <Button
            onClick={handlePrintPreview}
            disabled={paymentIsUpdating || isPrinting}
          >
            {isPrinting ? 'Mencetak bill...' : 'Cetak Bill Sementara'}
          </Button>
          <PaymentOption
            paymentType={paymentMethod}
            setPaymentType={setPaymentMethod}
          />
          <Button
            onClick={handlePay}
            disabled={paymentIsUpdating || isPrinting}
          >
            {paymentIsUpdating ? 'Memproses...' : 'Bayar'}
          </Button>
        </div>
      </div>
    </div>
  )
}

const OpenBills = () => {
  const [searchCustomer, setSearchCustomer] = useState('')

  // Fetch open bills from Local BE.
  const {
    data: transactionsData,
    isLoading: isLoadingTransactions,
    isError: isTransactionsError,
    refetch,
  } = useGetOpenBillTransactionsQuery()
  const {
    data: productBillsData,
    isLoading: isLoadingProductBills,
    isError: isProductBillsError,
    refetch: refetchProductBills,
  } = useGetProductOpenBillsQuery()

  const tableTransactions: OpenBillTransaction[] =
    transactionsData && 'data' in transactionsData ? transactionsData.data : []
  const productTransactions: OpenBillTransaction[] =
    productBillsData && 'data' in productBillsData
      ? productBillsData.data.map((sale) => {
          const createdAt = new Date(sale.createdAt)
          return {
            id: sale.id,
            billingSessionId: sale.billingSessionId ?? undefined,
            cashierName: sale.cashierName,
            customerName: sale.customerName ?? '-',
            switch: sale.relayNumber ?? 0,
            startTime: createdAt,
            endTime: createdAt,
            durationSeconds: 0,
            paymentType: 'bb',
            paymentOption: 'later',
            paymentStatus: 'unpaid',
            pricingType: 'product',
            tableId: sale.billingSessionId ?? 'product',
            totalAmount: sale.totalAmount,
            note: sale.note ?? undefined,
            createdAt,
            updatedAt: createdAt,
            payments: [],
            transactionKind: 'product',
            orderType: sale.orderType,
            items: sale.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineTotal: item.lineTotal,
            })),
          }
        })
      : []
  const transactions: OpenBillTransaction[] = [
    ...tableTransactions,
    ...productTransactions,
  ].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  )
  const isLoading = isLoadingTransactions || isLoadingProductBills

  const handlePaymentSuccess = () => {
    // Refetch the open bills after successful payment.
    refetch()
    refetchProductBills()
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
    {} as Record<string, OpenBillTransaction[]>
  )

  const sortedDates = Object.keys(groupedByDate).sort((a, b) => {
    const dateA = new Date(a)
    const dateB = new Date(b)
    return dateB.getTime() - dateA.getTime()
  })

  if (isLoading) {
    return (
      <div className="container mx-auto py-4 text-center text-white">
        Memuat Open Bill...
      </div>
    )
  }

  return (
    <div className="container mx-auto py-4">
      <h1 className="mb-5 text-2xl font-bold text-white">Open Bill</h1>
      {(isTransactionsError || isProductBillsError) && (
        <p role="alert" className="mb-5 rounded-lg bg-red-900/40 p-4 text-red-200">
          Sebagian Open Bill gagal dimuat. Coba muat ulang halaman.
        </p>
      )}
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
              <OpenBillCard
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
          Tidak ada Open Bill.
        </div>
      )}
    </div>
  )
}

export type { OpenBillTransaction }

export default OpenBills
