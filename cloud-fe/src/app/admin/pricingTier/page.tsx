'use client'

import Button from '@/components/button'
import { useGetLatestConfigurationQuery, usePublishConfigurationMutation } from '@/lib/redux/api/configurationApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { PricingTier } from '@shared-types/pricingTier'
import { useEffect, useState } from 'react'

const PricingTierAdminPage = () => {
  const { data: branches = [], isLoading: loadingBranches, isError: branchesError } =
    useGetBranchesQuery()
  const [branchId, setBranchId] = useState('')
  const {
    currentData: release,
    isFetching: loadingRelease,
    isError: releaseError,
  } = useGetLatestConfigurationQuery(branchId, { skip: !branchId })
  const [publishConfiguration, { isLoading: isPublishing }] =
    usePublishConfigurationMutation()
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>([])
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  useEffect(() => {
    setPricingTiers(release?.configuration.pricingTiers ?? [])
  }, [branchId, release])

  const updateTier = (
    index: number,
    field: keyof PricingTier,
    value: string
  ) => {
    setPricingTiers((current) =>
      current.map((tier, tierIndex) =>
        tierIndex === index
          ? {
              ...tier,
              [field]: field === 'price' ? Number(value) : value,
            }
          : tier
      )
    )
  }

  const handlePublish = async () => {
    if (!branchId || pricingTiers.length === 0) return
    try {
      const release = await publishConfiguration({
        branchId,
        configuration: {
          pricingTiers,
          promos: releaseForBranch?.configuration.promos ?? [],
        },
      }).unwrap()
      setNotice(`Rilis konfigurasi #${release.version} berhasil dipublikasikan.`)
    } catch {
      setNotice('Gagal mempublikasikan konfigurasi harga.')
    }
  }

  const releaseForBranch = release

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
          <h1 className="text-accent-silver text-2xl font-bold">
            Rilis Harga Cabang
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            Perubahan diterbitkan sebagai konfigurasi baru dan tidak mengubah snapshot sesi aktif.
          </p>
        </div>
        <label className="flex min-w-64 flex-col gap-1 text-sm text-gray-300">
          Cabang
          <select
            className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
            value={branchId}
            onChange={(event) => {
              setNotice('')
              setBranchId(event.target.value)
            }}
          >
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} — {branch.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {releaseError && (
        <p className="text-red-300">Gagal memuat rilis konfigurasi cabang.</p>
      )}
      {releaseForBranch && (
        <p className="text-sm text-gray-400">
          Rilis aktif: #{releaseForBranch.version} —{' '}
          {new Date(releaseForBranch.publishedAt).toLocaleString('id-ID')}
        </p>
      )}
      {!loadingRelease && !releaseForBranch && (
        <p className="text-amber-300">Cabang ini belum memiliki rilis harga.</p>
      )}

      <section className="space-y-4 rounded-lg border border-gray-700 p-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-white">Tarif per Jam</h2>
          <Button
            type="button"
            onClick={() =>
              setPricingTiers((current) => [
                ...current,
                { from: '10:00', to: '22:00', price: 0 },
              ])
            }
          >
            Tambah Tarif
          </Button>
        </div>

        {pricingTiers.map((tier, index) => (
          <div
            key={`${index}-${tier.from}-${tier.to}`}
            className="grid gap-3 rounded border border-gray-700 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <label className="flex flex-col gap-1 text-sm text-gray-300">
              Mulai
              <input
                type="time"
                value={tier.from}
                onChange={(event) => updateTier(index, 'from', event.target.value)}
                className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-gray-300">
              Selesai
              <input
                type="time"
                value={tier.to}
                onChange={(event) => updateTier(index, 'to', event.target.value)}
                className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-gray-300">
              Harga per jam (Rp)
              <input
                type="number"
                min="0"
                step="1"
                value={tier.price}
                onChange={(event) => updateTier(index, 'price', event.target.value)}
                className="rounded border border-gray-600 bg-gray-800 p-2 text-white"
              />
            </label>
            <Button
              type="button"
              extraClasses="self-end bg-red-700"
              onClick={() =>
                setPricingTiers((current) =>
                  current.filter((_item, tierIndex) => tierIndex !== index)
                )
              }
            >
              Hapus
            </Button>
          </div>
        ))}
        {!pricingTiers.length && (
          <p className="text-sm text-gray-400">Belum ada tarif. Tambahkan tarif sebelum menerbitkan.</p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          disabled={
            isPublishing ||
            loadingRelease ||
            !branchId ||
            pricingTiers.length === 0
          }
          onClick={handlePublish}
        >
          {isPublishing ? 'Menerbitkan...' : 'Terbitkan Rilis Harga'}
        </Button>
        {notice && <p role="status" className="text-sm text-gray-300">{notice}</p>}
      </div>
    </div>
  )
}

export default PricingTierAdminPage
