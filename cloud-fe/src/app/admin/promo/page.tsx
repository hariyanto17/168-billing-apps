'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import {
  useGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} from '@/lib/redux/api/configurationApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { Promo } from '@shared-types/promo'
import { FormEvent, useEffect, useState } from 'react'

const PromoManagement = () => {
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
  const [promos, setPromos] = useState<Promo[]>([])
  const [form, setForm] = useState({ name: '', totalHour: '', price: '' })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  useEffect(() => {
    setPromos(release?.configuration.promos ?? [])
    setEditingId(null)
    setForm({ name: '', totalHour: '', price: '' })
  }, [branchId, release])

  const resetForm = () => {
    setEditingId(null)
    setForm({ name: '', totalHour: '', price: '' })
  }

  const handleSavePromo = (event: FormEvent) => {
    event.preventDefault()
    const name = form.name.trim()
    const totalHour = Number(form.totalHour)
    const price = Number(form.price)
    if (
      !name ||
      !Number.isFinite(totalHour) ||
      totalHour <= 0 ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      setNotice('Isi nama, durasi positif, dan harga yang valid.')
      return
    }

    const now = new Date().toISOString()
    if (editingId) {
      setPromos((current) =>
        current.map((promo) =>
          promo.id === editingId
            ? { ...promo, name, totalHour, price, updatedAt: now }
            : promo
        )
      )
    } else {
      setPromos((current) => [
        ...current,
        {
          id: globalThis.crypto.randomUUID(),
          name,
          totalHour,
          price,
          createdAt: now,
          updatedAt: now,
        },
      ])
    }
    setNotice('')
    resetForm()
  }

  const handlePublish = async () => {
    if (!branchId) return
    try {
      const published = await publishConfiguration({
        branchId,
        configuration: {
          pricingTiers: release?.configuration.pricingTiers ?? [],
          promos,
        },
      }).unwrap()
      setNotice(`Rilis konfigurasi #${published.version} berhasil dipublikasikan.`)
    } catch {
      setNotice('Gagal mempublikasikan konfigurasi promo.')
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
          <h1 className="text-accent-silver text-2xl font-bold">
            Promo Cabang
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            Promo diterbitkan sebagai bagian dari rilis konfigurasi baru.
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
      {release && (
        <p className="text-sm text-gray-400">
          Rilis aktif: #{release.version} —{' '}
          {new Date(release.publishedAt).toLocaleString('id-ID')}
        </p>
      )}

      <form onSubmit={handleSavePromo} className="space-y-4 rounded-lg border p-4">
        <h2 className="text-xl font-semibold text-white">
          {editingId ? 'Edit Promo' : 'Tambah Promo'}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Input
            label="Nama Promo"
            name="name"
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
            }
            placeholder="Contoh: Paket Begadang"
          />
          <Input
            label="Total Jam"
            name="totalHour"
            type="number"
            min="0.01"
            step="0.01"
            value={form.totalHour}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                totalHour: event.target.value,
              }))
            }
          />
          <Input
            label="Harga"
            name="price"
            type="number"
            min="0"
            step="1"
            value={form.price}
            onChange={(event) =>
              setForm((current) => ({ ...current, price: event.target.value }))
            }
          />
        </div>
        <div className="flex gap-3">
          <Button type="submit">{editingId ? 'Simpan Promo' : 'Tambah Promo'}</Button>
          {editingId && (
            <Button type="button" onClick={resetForm} extraClasses="bg-gray-600">
              Batal
            </Button>
          )}
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-white">Daftar Promo</h2>
        {promos.map((promo) => (
          <div
            key={promo.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
          >
            <div>
              <p className="font-bold text-white">{promo.name}</p>
              <p className="text-sm text-gray-300">
                {promo.totalHour} jam — Rp {promo.price.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                onClick={() => {
                  setEditingId(promo.id)
                  setForm({
                    name: promo.name,
                    totalHour: String(promo.totalHour),
                    price: String(promo.price),
                  })
                }}
              >
                Edit
              </Button>
              <Button
                type="button"
                extraClasses="bg-red-700"
                onClick={() => {
                  setPromos((current) =>
                    current.filter((item) => item.id !== promo.id)
                  )
                  if (editingId === promo.id) resetForm()
                }}
              >
                Hapus
              </Button>
            </div>
          </div>
        ))}
        {!promos.length && (
          <p className="text-sm text-gray-400">Belum ada promo untuk cabang ini.</p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        {!release?.configuration.pricingTiers.length && (
          <p className="text-amber-300">
            Terbitkan tarif cabang terlebih dahulu sebelum menerbitkan promo.
          </p>
        )}
        <Button
          type="button"
          disabled={
            isPublishing ||
            loadingRelease ||
            !release?.configuration.pricingTiers.length
          }
          onClick={handlePublish}
        >
          {isPublishing ? 'Menerbitkan...' : 'Terbitkan Rilis Promo'}
        </Button>
        {notice && <p role="status" className="text-sm text-gray-300">{notice}</p>}
      </div>
    </div>
  )
}

export default PromoManagement
