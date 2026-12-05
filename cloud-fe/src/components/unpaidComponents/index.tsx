'use client'

import Input from '@/components/input'
import { useGetOpenBillTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { Transaction } from '@shared-types/transaction'
import { useEffect, useMemo, useState } from 'react'

const OpenBills = () => {
  const [branchId, setBranchId] = useState('')
  const [searchCustomer, setSearchCustomer] = useState('')
  const {
    data: branches = [],
    isLoading: branchesLoading,
    isError: branchesError,
  } = useGetBranchesQuery()
  const reportBranchId = branchId || branches[0]?.id
  const {
    data: transactionsResponse,
    isLoading,
    isError,
  } = useGetOpenBillTransactionsQuery(
    { branchId: reportBranchId },
    { skip: !reportBranchId }
  )

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  const transactions = useMemo(
    () => transactionsResponse?.data ?? [],
    [transactionsResponse]
  )
  const filteredTransactions = useMemo(
    () =>
      transactions.filter((transaction) =>
        transaction.customerName
          ?.toLowerCase()
          .includes(searchCustomer.toLowerCase())
      ),
    [transactions, searchCustomer]
  )
  const groupedByDate = useMemo(
    () =>
      filteredTransactions.reduce(
        (groups, transaction) => {
          const date = new Date(transaction.endTime).toLocaleDateString(
            'id-ID',
            {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            }
          )
          groups[date] ??= []
          groups[date].push(transaction)
          return groups
        },
        {} as Record<string, Transaction[]>
      ),
    [filteredTransactions]
  )

  if (branchesLoading || isLoading) {
    return (
      <div className="container mx-auto py-4 text-center text-white">
        Memuat Open Bill...
      </div>
    )
  }
  if (isError || branchesError) {
    return (
      <div className="container mx-auto py-4 text-center text-red-300">
        Gagal memuat laporan Open Bill.
      </div>
    )
  }

  return (
    <div className="container mx-auto space-y-6 py-4">
      <h1 className="text-accent-silver text-2xl font-bold">
        Open Bill
      </h1>
      <p className="text-sm text-gray-400">
        Laporan Cloud bersifat baca-saja. Pembayaran tetap dicatat di Local BE
        dan dikirim melalui sinkronisasi transaksi.
      </p>
      <div className="grid gap-4">
        <Input
          placeholder="Cari nama customer"
          value={searchCustomer}
          onChange={(event) => setSearchCustomer(event.target.value)}
        />
      </div>

      {Object.entries(groupedByDate).map(([date, dailyTransactions]) => (
        <section key={date} className="space-y-3">
          <h2 className="text-lg font-semibold text-white">{date}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {dailyTransactions.map((transaction) => {
              const paid = (transaction.payments ?? []).reduce(
                (sum, payment) => sum + payment.amount,
                0
              )
              const outstanding = Math.max(transaction.totalAmount - paid, 0)
              return (
                <article
                  key={transaction.id}
                  className="rounded-lg border border-gray-700 bg-gray-800 p-4 text-gray-200"
                >
                  <h3 className="font-semibold">
                    {transaction.customerName || 'Tanpa nama customer'}
                  </h3>
                  <p className="mt-1 text-sm text-gray-400">
                    Meja #{transaction.switch}
                  </p>
                  <p className="text-sm text-gray-400">
                    Kasir: {transaction.cashierName} · Status:{' '}
                    {transaction.paymentStatus === 'partial'
                      ? 'Pembayaran sebagian'
                      : 'Open Bill'}
                  </p>
                  <p className="mt-3 text-sm">
                    Tagihan: Rp {transaction.totalAmount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-sm">
                    Sudah dibayar: Rp {paid.toLocaleString('id-ID')}
                  </p>
                  <p className="font-semibold text-amber-300">
                    Sisa: Rp {outstanding.toLocaleString('id-ID')}
                  </p>
                </article>
              )
            })}
          </div>
        </section>
      ))}
      {!filteredTransactions.length && (
        <p className="text-center text-gray-400">
          Tidak ada Open Bill dalam 365 hari terakhir.
        </p>
      )}
    </div>
  )
}

export default OpenBills
