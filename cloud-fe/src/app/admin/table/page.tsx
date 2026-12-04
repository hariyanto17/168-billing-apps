'use client'

import Button from '@/components/button'
import {
  useGetLatestConfigurationQuery,
  useGetMaxTableCountQuery,
  usePublishConfigurationMutation,
} from '@/lib/redux/api/configurationApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { BillingTable } from '@shared-types/sync'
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
  const [publishConfiguration, { isLoading: isPublishing }] =
    usePublishConfigurationMutation()
  const [tables, setTables] = useState<BillingTable[]>([])
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  useEffect(() => {
    setTables(release?.configuration.tables ?? [])
  }, [branchId, release])

  const renumberTables = (items: BillingTable[]) =>
    items.map((table, index) => ({
      ...table,
      name:
        table.name === `Meja ${table.switch}`
          ? `Meja ${index + 1}`
          : table.name,
      switch: index + 1,
    }))

  const handleAddTable = () => {
    if (maxTableCount === undefined || tables.length >= maxTableCount) {
      if (maxTableCount !== undefined) {
        setNotice(`Jumlah meja maksimal ${maxTableCount}.`)
      }
      return
    }
    const number = tables.length + 1
    setTables((current) => [
      ...current,
      {
        id: globalThis.crypto.randomUUID(),
        name: `Meja ${number}`,
        switch: number,
      },
    ])
    setNotice('')
  }

  const handlePublish = async () => {
    if (!branchId) return
    if (tables.some((table) => !table.name.trim())) {
      setNotice('Nama setiap meja harus diisi.')
      return
    }
    try {
      const published = await publishConfiguration({
        branchId,
        configuration: {
          pricingTiers: release?.configuration.pricingTiers ?? [],
          promos: release?.configuration.promos ?? [],
          tables,
        },
      }).unwrap()
      setNotice(
        `Perubahan meja berhasil disimpan pada rilis #${published.version}.`
      )
    } catch (error) {
      console.error('[Tables] Save failed:', error)
      setNotice(
        'Gagal menyimpan perubahan meja. Pastikan batas jumlah meja tidak terlampaui.'
      )
    }
  }

  if (loadingBranches) return <p>Memuat cabang...</p>
  if (branchesError) {
    return <p className="text-red-300">Gagal memuat daftar cabang.</p>
  }
  if (!branches.length) {
    return <p className="text-amber-300">Admin ini belum memiliki cabang.</p>
  }

  return (
    <div className="container mx-auto space-y-6 p-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-accent-silver text-2xl font-bold">CRUD Meja</h1>
          <p className="mt-1 text-sm text-gray-400">
            Nomor meja dimulai dari 1. Maksimal{' '}
            {maxTableCount === undefined ? '...' : maxTableCount} meja.
          </p>
        </div>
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
      {!loadingRelease && !release && (
        <p className="text-amber-300">
          Cabang ini belum memiliki rilis konfigurasi. Simpan meja untuk membuat
          rilis pertama.
        </p>
      )}

      <section className="space-y-4 rounded-lg border border-gray-700 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-white">
            Daftar Meja ({tables.length}/{maxTableCount ?? '...'})
          </h2>
          <Button
            type="button"
            disabled={
              loadingRelease ||
              loadingTableLimit ||
              maxTableCount === undefined ||
              tables.length >= maxTableCount
            }
            onClick={handleAddTable}
          >
            Tambah Meja
          </Button>
        </div>

        {tables.map((table, index) => (
          <div
            key={table.id}
            className="grid gap-3 rounded border border-gray-700 p-3 sm:grid-cols-[120px_1fr_auto]"
          >
            <label className="flex flex-col gap-1 text-sm text-gray-300">
              Nomor meja
              <input
                type="number"
                value={table.switch}
                readOnly
                className="rounded border border-gray-600 bg-gray-900 p-2 text-gray-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-gray-300">
              Nama meja
              <input
                type="text"
                maxLength={100}
                value={table.name}
                onChange={(event) =>
                  setTables((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, name: event.target.value }
                        : item
                    )
                  )
                }
                className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
              />
            </label>
            <Button
              type="button"
              extraClasses="self-end bg-red-700"
              onClick={() =>
                setTables((current) =>
                  renumberTables(current.filter((item) => item.id !== table.id))
                )
              }
            >
              Hapus
            </Button>
          </div>
        ))}
        {!tables.length && (
          <p className="text-sm text-gray-400">
            Belum ada meja. Tambahkan meja baru.
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          disabled={
            isPublishing ||
            loadingRelease ||
            loadingTableLimit ||
            maxTableCount === undefined ||
            !branchId
          }
          onClick={handlePublish}
        >
          {isPublishing ? 'Menyimpan...' : 'Simpan Perubahan Meja'}
        </Button>
        {notice && (
          <p role="status" className="text-sm text-gray-300">
            {notice}
          </p>
        )}
      </div>
    </div>
  )
}

export default TableManagement
