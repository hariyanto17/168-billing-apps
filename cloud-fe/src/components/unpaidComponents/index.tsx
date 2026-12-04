'use client'

import Input from '@/components/input'
import { useGetUnpaidTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { Transaction } from '@shared-types/transaction'
import { useMemo, useState } from 'react'

const Unpaid = () => {
  const [branchId, setBranchId] = useState('')
  const [searchCustomer, setSearchCustomer] = useState('')
  const { data: branches = [], isError: branchesError } = useGetBranchesQuery()
  const {
    data: transactionsResponse,
    isLoading,
    isError,
  } = useGetUnpaidTransactionsQuery({ branchId: branchId || undefined })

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

  if (isLoading) {
    return (
      <div className="container mx-auto py-4 text-center text-white">
        Memuat transaksi belum lunas...
      </div>
    )
  }
  if (isError || branchesError) {
    return (
      <div className="container mx-auto py-4 text-center text-red-300">
        Gagal memuat laporan transaksi belum lunas.
      </div>
    )
  }

  return (
    <div className="container mx-auto space-y-6 py-4">
      <h1 className="text-accent-silver text-2xl font-bold">
        Rekonsiliasi Belum Lunas
      </h1>
      <p className="text-sm text-gray-400">
        Laporan Cloud bersifat baca-saja. Pembayaran tetap dicatat di Local BE
        dan dikirim melalui sinkronisasi transaksi.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm text-gray-300">
          Cabang
          <select
            className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
          >
            <option value="">Semua cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} — {branch.name}
              </option>
            ))}
          </select>
        </label>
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
              const branchName =
                branches.find((branch) => branch.id === transaction.branchId)?.name ??
                'Cabang tidak diketahui'
              return (
                <article
                  key={transaction.id}
                  className="rounded-lg border border-gray-700 bg-gray-800 p-4 text-gray-200"
                >
                  <h3 className="font-semibold">
                    {transaction.customerName || 'Tanpa nama customer'}
                  </h3>
                  <p className="mt-1 text-sm text-gray-400">
                    Cabang: {branchName} · Meja #{transaction.switch}
                  </p>
                  <p className="text-sm text-gray-400">
                    Kasir: {transaction.cashierName} · Status: {transaction.paymentStatus}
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
          Tidak ada transaksi belum lunas dalam 365 hari terakhir.
        </p>
      )}
    </div>
  )
}

export default Unpaid
