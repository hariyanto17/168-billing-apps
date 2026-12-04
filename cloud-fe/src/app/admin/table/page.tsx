'use client'

import {
  useGetLatestConfigurationQuery,
  useGetMaxTableCountQuery,
} from '@/lib/redux/api/configurationApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { useEffect, useState } from 'react'

const TableManagement = () => {
  const {
    data: branches = [],
    isLoading: loadingBranches,
    isError: branchesError,
  } = useGetBranchesQuery()
  const [branchId, setBranchId] = useState('')
  const {
    currentData: release,
    isFetching: loadingRelease,
    isError: releaseError,
  } = useGetLatestConfigurationQuery(branchId, { skip: !branchId })
  const {
    data: maxTableCount,
    isLoading: loadingTableLimit,
    isError: tableLimitError,
  } = useGetMaxTableCountQuery()
  const tables = release?.configuration.tables ?? []

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  if (loadingBranches) return <p>Memuat cabang...</p>
  if (branchesError) {
    return <p className="text-red-300">Gagal memuat daftar cabang.</p>
  }
  if (!branches.length) {
    return <p className="text-amber-300">Admin ini belum memiliki cabang.</p>
  }

  return (
    <div className="container mx-auto space-y-6 p-4">
      <div>
        <h1 className="text-accent-silver text-2xl font-bold">Daftar Meja</h1>
        <p className="mt-1 text-sm text-gray-400">
          Meja dibuat otomatis oleh seeder. Batas jumlah meja:{' '}
          {maxTableCount === undefined ? '...' : maxTableCount}.
        </p>
      </div>

      {releaseError && (
        <p className="text-red-300">Gagal memuat konfigurasi meja cabang.</p>
      )}
      {tableLimitError && (
        <p className="text-red-300">Gagal memuat batas maksimal jumlah meja.</p>
      )}
      {loadingTableLimit && (
        <p className="text-gray-400">Memuat batas jumlah meja...</p>
      )}
      {!loadingRelease && !release && !releaseError && (
        <p className="text-amber-300">
          Cabang ini belum memiliki rilis konfigurasi meja. Jalankan seeder
          untuk membuat daftar meja.
        </p>
      )}

      <section className="space-y-4 rounded-lg border border-gray-700 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-white">
            Meja ({tables.length}/{maxTableCount ?? '...'})
          </h2>
        </div>

        {loadingRelease && (
          <p className="text-gray-400">Memuat daftar meja...</p>
        )}
        {tables.map((table) => (
          <div
            key={table.id}
            className="grid gap-3 rounded border border-gray-700 p-3 sm:grid-cols-[120px_1fr]"
          >
            <p className="text-sm text-gray-400">Nomor {table.switch}</p>
            <p className="font-medium text-white">{table.name}</p>
          </div>
        ))}
        {!loadingRelease && release && !tables.length && (
          <p className="text-sm text-gray-400">
            Rilis konfigurasi belum memiliki meja. Jalankan seeder untuk membuat
            daftar meja.
          </p>
        )}
      </section>
    </div>
  )
}

export default TableManagement
