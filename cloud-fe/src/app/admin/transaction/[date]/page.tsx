'use client'

import Button from '@/components/button'
import FilterButton from '@/components/filterButton'
import Modal from '@/components/modal'
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { RootState } from '@/lib/redux/store'
import { PlayInLocation, Transaction } from '@shared-types/index'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

const TransactionDetailsPage = () => {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const { currentUser: user } = useSelector((state: RootState) => state.user)

  const [showFilter, setShowFilter] = useState(false)
  const [filterPaymentType, setFilterPaymentType] = useState<string>('')
  const [filterType, setFilterType] = useState<PlayInLocation[]>([
    'vip1',
    'vip2',
    'ps',
  ])
  const [filterCreator, setFilterCreator] = useState<string>('all')

  const date = params.date as string
  const branchId = searchParams.get('branchId') || undefined
  const reportRange = useMemo(() => {
    const start = new Date(`${date}T04:00:00`)
    if (!Number.isFinite(start.getTime())) {
      return { startDate: date, endDate: date }
    }
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    return { startDate: start.toISOString(), endDate: end.toISOString() }
  }, [date])

  // Fetch transactions with date filter from PostgreSQL
  const { data, isLoading, isError } = useGetTransactionsQuery({
    ...reportRange,
    branchId,
  })

  const allTransactions = useMemo(() => data?.data || [], [data])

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
    const uniqueCreators = new Set(
      allTransactions.map((trx) => trx.cashierName)
    )
    return Array.from(uniqueCreators).filter(Boolean).sort()
  }, [allTransactions])

  const filteredTransactions = useMemo(() => {
    let result = allTransactions

    if (filterType.length > 0 && filterType.length < 3) {
      result = result.filter((trx) =>
        filterType.includes(trx.location as PlayInLocation)
      )
    }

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
  }, [allTransactions, filterType, filterCreator, filterPaymentType])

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
        acc[payment.paymentType] =
          (acc[payment.paymentType] || 0) + payment.amount
      }
      return acc
    }, {} as Record<string, number>)
  }, [filteredTransactions, filterPaymentType])

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`
  }

  const formatTime = (dateValue: Date | string) => {
    const d = new Date(dateValue)
    return d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getLocationDisplay = (trx: Transaction, switchNum: number) => {
    if (trx.transactionKind === 'product') return 'Produk'
    const location = trx.location
    if (location === 'ps') {
      return `PS ${switchNum}`
    }
    return `${location.toUpperCase()} Meja ${switchNum}`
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
      {isError && (
        <p role="alert" className="mb-6 rounded-lg bg-red-900/40 p-4 text-center text-red-200">
          Gagal memuat detail transaksi. Silakan coba lagi.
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
                    {formatTime(trx.createdAt)}
                  </span>
                  <span className="text-accent-silver text-xl font-bold">
                    {formatCurrency(trx.totalAmount)}
                  </span>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">
                      {trx.transactionKind === 'product' ? 'Jenis:' : 'Nomor Meja:'}
                    </span>
                    <span className="font-medium text-gray-200">
                      {getLocationDisplay(trx, trx.switch)}
                    </span>
                  </div>
                  {trx.transactionKind === 'product' ? (
                    <div className="space-y-1">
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
                          {formatTime(trx.startTime)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Jam Berakhir:</span>
                        <span className="font-medium text-gray-200">
                          {formatTime(trx.endTime)}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-400">Metode Bayar:</span>
                    <span className="font-medium text-gray-200 uppercase">
                      {trx.payments?.length
                        ? trx.payments
                            .map((payment) => `${payment.paymentType} ${formatCurrency(payment.amount)}`)
                            .join(' · ')
                        : trx.paymentType}
                    </span>
                  </div>
                  {trx.note && (
                    <div className="flex justify-between">
                      <span className="text-gray-400">Catatan:</span>
                      <span className="font-medium text-gray-200">
                        {trx.note}
                      </span>
                    </div>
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

        <h3 className="text-accent-silver mb-4 text-sm font-medium">
          Filter berdasarkan tempat
        </h3>

        <div className="mb-4 flex space-x-4">
          <FilterButton
            onClick={() => setFilterType(['vip1', 'vip2', 'ps'])}
            active={filterType.length === 3}
          >
            Semua
          </FilterButton>
          <FilterButton
            onClick={() => {
              setFilterType((prev) =>
                prev.includes('ps')
                  ? prev.filter((t) => t !== 'ps')
                  : [...prev, 'ps']
              )
            }}
            active={filterType.includes('ps')}
          >
            PS
          </FilterButton>
          <FilterButton
            onClick={() => {
              setFilterType((prev) =>
                prev.includes('vip1')
                  ? prev.filter((t) => t !== 'vip1')
                  : [...prev, 'vip1']
              )
            }}
            active={filterType.includes('vip1')}
          >
            VIP 1
          </FilterButton>
          <FilterButton
            onClick={() => {
              setFilterType((prev) =>
                prev.includes('vip2')
                  ? prev.filter((t) => t !== 'vip2')
                  : [...prev, 'vip2']
              )
            }}
            active={filterType.includes('vip2')}
          >
            VIP 2
          </FilterButton>
        </div>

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
          {['tunai', 'qris', 'bb'].map((value) => (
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
