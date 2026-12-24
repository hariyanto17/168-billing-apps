'use client'

import Button from '@/components/button'
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { useGetProductSalesQuery } from '@/lib/redux/api/productApi'
import { RootState } from '@/lib/redux/store'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import FilterButton from './filterButton'
import Modal from '@/components/modal'
import { getSafeDate } from '@shared-utils/getSafeDate'
import { Transaction } from '@shared-types/index'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useChangeTransactionPaymentMethodMutation } from '@/lib/redux/api/transactionApi'
import { useUpdateProductSalePaymentMethodMutation } from '@/lib/redux/api/productApi'

const TransactionDetailsPage = () => {
  const params = useParams()
  const router = useRouter()
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [showFilter, setShowFilter] = useState(false)
  const [filterPaymentType, setFilterPaymentType] = useState<string>('')
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filterCreator, setFilterCreator] = useState<string>('all')
  const [changeTablePaymentMethod, { isLoading: isChangingTablePayment }] =
    useChangeTransactionPaymentMethodMutation()
  const [changeProductPaymentMethod, { isLoading: isChangingProductPayment }] =
    useUpdateProductSalePaymentMethodMutation()

  const date = params.date as string
  const reportRange = useMemo(() => {
    const start = new Date(`${date}T04:00:00`)
    if (!Number.isFinite(start.getTime())) {
      return { startDate: date, endDate: date }
    }
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    return { startDate: start.toISOString(), endDate: end.toISOString() }
  }, [date])

  // Fetch transactions from API with date and user filtering
  const {
    data: transactionsResponse,
    isLoading: isFetching,
    isError: isTransactionError,
  } =
    useGetTransactionsQuery({
      ...reportRange,
      // Pass userName for non-admin users so backend filters by employee
      userName: user?.role !== 'admin' ? user?.name : undefined,
    })
  const {
    data: productSalesResponse,
    isLoading: isFetchingProductSales,
    isError: isProductSalesError,
  } = useGetProductSalesQuery(reportRange)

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

  const creators = useMemo(() => {
    const uniqueCreators = new Set(transactions.map((trx) => trx.cashierName))
    return Array.from(uniqueCreators).filter(Boolean).sort()
  }, [transactions])

  const filteredTransactions = useMemo(() => {
    let result = transactions
    if (filterCreator !== 'all') {
      result = result.filter((trx) => trx.cashierName === filterCreator)
    }

    if (filterPaymentType) {
      result = result.filter((trx) =>
        trx.payments?.length
          ? trx.payments.some((payment) => payment.paymentType === filterPaymentType)
          : trx.paymentType === filterPaymentType
      )
    }
    return result
  }, [transactions, filterCreator, filterPaymentType])

  const totalAmount = useMemo(() => {
    return filteredTransactions.reduce(
      (acc, curr) => {
        if (!filterPaymentType || !curr.payments?.length) {
          return acc + (curr.totalAmount || 0)
        }
        return (
          acc +
          curr.payments.reduce(
            (sum, payment) =>
              payment.paymentType === filterPaymentType ? sum + payment.amount : sum,
            0
          )
        )
      },
      0
    )
  }, [filteredTransactions, filterPaymentType])

  const totalByPaymentType = useMemo(() => {
    return filteredTransactions.reduce((acc, curr) => {
      const payments =
        curr.payments?.length
          ? curr.payments
          : [{ paymentType: curr.paymentType, amount: curr.totalAmount }]
      for (const payment of payments) {
        if (filterPaymentType && payment.paymentType !== filterPaymentType) continue
        acc[payment.paymentType] = (acc[payment.paymentType] || 0) + payment.amount
      }
      return acc
    }, {} as Record<string, number>)
  }, [filteredTransactions, filterPaymentType])

  const canCorrectPaymentMethod = (transaction: Transaction) => {
    if (!user?.permissions?.includes('transaction:resolve')) return false
    if (transaction.transactionKind !== 'product' && transaction.paymentStatus !== 'paid') {
      return false
    }
    const payments = transaction.payments ?? []
    if (payments.length === 0) {
      return transaction.transactionKind !== 'product' && transaction.paymentType === 'transfer'
    }
    return (
      payments.length === 1 &&
      payments[0].paymentType === 'transfer' &&
      Math.round(payments[0].amount * 100) ===
        Math.round(transaction.totalAmount * 100)
    )
  }

  const handleChangePaymentMethod = async (transaction: Transaction) => {
    if (
      !window.confirm(
        'Ubah metode pembayaran dari Transfer ke Tunai? Nominal transaksi tidak berubah.'
      )
    ) {
      return
    }
    try {
      if (transaction.transactionKind === 'product') {
        await changeProductPaymentMethod({
          id: transaction.id,
          paymentType: 'tunai',
        }).unwrap()
      } else {
        await changeTablePaymentMethod({
          id: transaction.id,
          paymentType: 'tunai',
        }).unwrap()
      }
      showSuccessAlert('Metode pembayaran berhasil diubah ke Tunai')
    } catch (error) {
      console.error('Payment method correction failed:', error)
      showErrorAlert('Metode pembayaran gagal diubah. Muat ulang data dan coba lagi.')
    }
  }

  // Process API response
  useEffect(() => {
    if (isFetching || isFetchingProductSales) return

    setIsLoading(true)
    try {
      const tableTransactions = transactionsResponse?.data ?? []
      const productTransactions: Transaction[] =
        productSalesResponse?.status === 'success'
          ? productSalesResponse.data.map((sale) => {
              const createdAt = new Date(sale.createdAt)
              const payments = sale.payments.map((payment) => ({
                id: payment.id,
                transactionId: sale.id,
                paymentType: payment.paymentType,
                amount: payment.amount,
                createdAt: new Date(payment.createdAt),
              }))
              return {
                id: sale.id,
                cashierName: sale.cashierName,
                customerName: sale.customerName ?? '-',
                switch: 0,
                startTime: createdAt,
                endTime: createdAt,
                durationSeconds: 0,
                paymentType: payments[0]?.paymentType ?? 'tunai',
                paymentOption: 'now',
                paymentStatus: 'paid',
                pricingType: 'product',
                tableId: 'product',
                totalAmount: sale.totalAmount,
                note: sale.note ?? undefined,
                createdAt,
                updatedAt: createdAt,
                payments,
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
      const fetchedTransactions = [...tableTransactions, ...productTransactions]

      // Sort by createdAt descending
      fetchedTransactions.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      setTransactions(fetchedTransactions)
    } catch (error) {
      console.error('Error processing transactions: ', error)
    } finally {
      setIsLoading(false)
    }
  }, [
    isFetching,
    isFetchingProductSales,
    productSalesResponse,
    transactionsResponse,
  ])

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`
  }

  if (isLoading || isFetching || isFetchingProductSales) {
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
      {(isTransactionError || isProductSalesError) && (
        <p role="alert" className="mb-6 rounded-lg bg-red-900/40 p-4 text-center text-red-200">
          Sebagian detail transaksi gagal dimuat. Silakan coba lagi.
        </p>
      )}

      <div className="mb-8 text-center">
        <p className="text-gray-400">
          Total Transaksi ({filteredTransactions.length})
        </p>
        <p className="text-accent-silver text-3xl font-bold">
          {formatCurrency(totalAmount)}
        </p>
        <div className="mt-2 flex justify-center gap-4">
          {Object.entries(totalByPaymentType).map(([type, amount]) => (
            <p key={type} className="flex flex-col text-sm text-gray-400">
              <span className="uppercase">{type}:</span>{' '}
              <span className="font-semibold text-gray-200">
                {formatCurrency(amount)}
              </span>
            </p>
          ))}
        </div>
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
                    {getSafeDate(trx.createdAt).toLocaleTimeString('id-ID', {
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
                    <span className="text-gray-400">
                      {trx.transactionKind === 'product'
                        ? 'Jenis pesanan:'
                        : 'Nomor Meja:'}
                    </span>
                    <span className="font-medium text-gray-200">
                      {trx.transactionKind === 'product'
                        ? trx.orderType === 'courier'
                          ? 'Kurir (takeaway)'
                          : trx.orderType === 'table'
                            ? 'Meja'
                            : 'Cafe'
                        : `Meja ${trx.switch}`}
                    </span>
                  </div>
                  {trx.transactionKind === 'product' ? (
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-gray-400">Nama Customer:</span>
                        <span className="font-medium text-gray-200">
                          {trx.customerName || '-'}
                        </span>
                      </div>
                      <span className="text-gray-400">Produk:</span>
                      {trx.items?.map((item) => (
                        <p key={item.productId} className="font-medium text-gray-200">
                          {item.quantity} × {item.productName} · {formatCurrency(item.lineTotal)}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Nama Customer:</span>
                        <span className="font-medium text-gray-200">
                          {trx.customerName || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Jam Mulai:</span>
                        <span className="font-medium text-gray-200">
                          {getSafeDate(trx.startTime).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Jam Berakhir:</span>
                        <span className="font-medium text-gray-200">
                          {getSafeDate(trx.endTime).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-400">Metode Bayar:</span>
                    {trx.payments && trx.payments.length > 0 ? (
                      <div className="text-right">
                        {trx.payments.map((payment) => (
                          <div
                            key={payment.id}
                            className="font-medium text-gray-200 uppercase"
                          >
                            {payment.paymentType}:{' '}
                            {new Intl.NumberFormat('id-ID', {
                              style: 'currency',
                              currency: 'IDR',
                              minimumFractionDigits: 0,
                            }).format(payment.amount)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="font-medium text-gray-200 uppercase">
                        {trx.paymentType}
                      </span>
                    )}
                  </div>
                  {canCorrectPaymentMethod(trx) && (
                    <button
                      type="button"
                      onClick={() => void handleChangePaymentMethod(trx)}
                      disabled={isChangingTablePayment || isChangingProductPayment}
                      className="mt-2 rounded-md border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-900/30 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isChangingTablePayment || isChangingProductPayment
                        ? 'Menyimpan...'
                        : 'Ubah metode ke Tunai'}
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-gray-700 pt-3">
                <div>
                  <span className="text-xs text-gray-400">Kasir: </span>
                  <span className="text-sm font-semibold text-gray-300">
                    {trx.cashierName}
                  </span>
                </div>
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

      <button
        className="text-accent-silver fixed right-8 bottom-8 rounded-md border border-purple-800 px-4 py-2 font-bold"
        onClick={() => setShowFilter(true)}
      >
        Filter
      </button>

      <Modal
        show={showFilter}
        onClose={() => setShowFilter(false)}
        extraClasses="flex flex-col flex-1 h-full"
      >
        <h2 className="text-md text-accent-silver mb-4 font-semibold">
          Filter data transaksi
        </h2>

        {user?.role === 'admin' && (
          <>
            <h3 className="text-accent-silver mb-4 text-sm font-medium">
              Filter berdasarkan Kasir
            </h3>

            {creators.length > 0 && (
              <div className="mb-8 flex flex-wrap gap-2">
                <FilterButton
                  onClick={() => setFilterCreator('all')}
                  active={filterCreator === 'all'}
                >
                  Semua Kasir
                </FilterButton>
                {creators.map((creator) => (
                  <FilterButton
                    key={creator}
                    onClick={() => setFilterCreator(creator)}
                    active={filterCreator === creator}
                  >
                    {creator}
                  </FilterButton>
                ))}
              </div>
            )}
          </>
        )}

        <h3 className="text-accent-silver mb-4 text-sm font-medium">
          Filter berdasarkan metode pembayaran
        </h3>
        <div className="mb-4 flex space-x-4">
          <FilterButton
            onClick={() => setFilterPaymentType('')}
            active={filterPaymentType === ''}
          >
            Semua
          </FilterButton>
          {['tunai', 'transfer', 'bb'].map((value) => (
            <FilterButton
              key={value}
              onClick={() => setFilterPaymentType(value)}
              active={filterPaymentType === value}
            >
              {value}
            </FilterButton>
          ))}
        </div>
        <div className="flex-1" />
        <Button onClick={() => setShowFilter(false)}>Terapkan Filter</Button>
      </Modal>
    </div>
  )
}

export default TransactionDetailsPage
