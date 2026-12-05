'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import {
  useGetLatestConfigurationQuery,
  useLazyGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} from '@/lib/redux/api/configurationApi'
import { Promo } from '@shared-types/promo'
import { FormEvent, useEffect, useRef, useState } from 'react'

const PromoManagement = () => {
  const {
    currentData: release,
    isFetching: loadingRelease,
    isError: releaseError,
  } = useGetLatestConfigurationQuery(undefined)
  const [fetchLatestConfiguration] = useLazyGetLatestConfigurationQuery()
  const [publishConfiguration] = usePublishConfigurationMutation()
  const [promos, setPromos] = useState<Promo[]>([])
  const [form, setForm] = useState({ name: '', totalHour: '', price: '' })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [isSavingPromo, setIsSavingPromo] = useState(false)
  const publishInProgress = useRef(false)

  useEffect(() => {
    setPromos(release?.configuration.promos ?? [])
    setEditingId(null)
    setForm({ name: '', totalHour: '', price: '' })
  }, [release])

  const resetForm = () => {
    setEditingId(null)
    setForm({ name: '', totalHour: '', price: '' })
  }

  const publishPromos = async (
    updatePromos: (currentPromos: Promo[]) => Promo[],
    changeDescription: string
  ): Promise<boolean> => {
    if (publishInProgress.current) return false
    if (loadingRelease || releaseError) {
      setNotice('Konfigurasi terbaru tidak tersedia. Coba muat ulang halaman.')
      return false
    }

    publishInProgress.current = true
    setIsSavingPromo(true)
    setNotice('')
    try {
      const latestRelease = await fetchLatestConfiguration(
        undefined,
        false
      ).unwrap()
      const nextPromos = updatePromos(
        latestRelease?.configuration.promos ?? []
      )
      const published = await publishConfiguration({
        configuration: {
          pricingTiers: latestRelease?.configuration.pricingTiers ?? [],
          promos: nextPromos,
        },
      }).unwrap()
      setPromos(published.configuration.promos)
      setNotice(
        `Promo ${changeDescription}. Rilis #${published.version} diterbitkan; Local menyinkronkannya otomatis saat tersambung.`
      )
      return true
    } catch (error) {
      console.error('[Promo] Failed to publish promo changes:', error)
      setNotice(
        'Perubahan promo belum dapat dikonfirmasi. Periksa rilis terbaru sebelum mencoba lagi.'
      )
      return false
    } finally {
      publishInProgress.current = false
      setIsSavingPromo(false)
    }
  }

  const handleSavePromo = async (event: FormEvent) => {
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
    const promoId = editingId
    const updatePromos = promoId
      ? (currentPromos: Promo[]) => {
          if (!currentPromos.some((promo) => promo.id === promoId)) {
            throw new Error('PROMO_NOT_FOUND')
          }
          return currentPromos.map((promo) =>
            promo.id === promoId
              ? { ...promo, name, totalHour, price, updatedAt: now }
              : promo
          )
        }
      : (currentPromos: Promo[]) => [
          ...currentPromos,
          {
            id: globalThis.crypto.randomUUID(),
            name,
            totalHour,
            price,
            createdAt: now,
            updatedAt: now,
          },
        ]
    const changeDescription = promoId ? 'diperbarui' : 'ditambahkan'
    if (await publishPromos(updatePromos, changeDescription)) resetForm()
  }

  const handleDeletePromo = async (promoId: string) => {
    const removePromo = (currentPromos: Promo[]) => {
      if (!currentPromos.some((promo) => promo.id === promoId)) {
        throw new Error('PROMO_NOT_FOUND')
      }
      return currentPromos.filter((promo) => promo.id !== promoId)
    }
    if (await publishPromos(removePromo, 'dihapus')) {
      if (editingId === promoId) resetForm()
    }
  }

  return (
    <div className="container mx-auto space-y-6 p-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-accent-silver text-2xl font-bold">
            Manajemen Promo
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            Perubahan promo diterbitkan otomatis dan disinkronkan ke Local saat
            tersambung.
          </p>
        </div>
      </div>

      {loadingRelease && (
        <p className="text-sm text-gray-400">Memuat konfigurasi Local...</p>
      )}
      {releaseError && (
        <p role="alert" className="text-red-300">
          Gagal memuat konfigurasi Local. Promo belum dapat diterbitkan.
        </p>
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
            required
            disabled={isSavingPromo || loadingRelease || releaseError}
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
            required
            disabled={isSavingPromo || loadingRelease || releaseError}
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
            required
            disabled={isSavingPromo || loadingRelease || releaseError}
            min="0"
            step="1"
            value={form.price}
            onChange={(event) =>
              setForm((current) => ({ ...current, price: event.target.value }))
            }
          />
        </div>
        <div
          className={`flex gap-3 ${
            editingId
              ? 'flex-col-reverse sm:ml-auto sm:w-72 sm:flex-row'
              : ''
          }`}
        >
          <Button
            type="submit"
            disabled={isSavingPromo || loadingRelease || releaseError}
            extraClasses={editingId ? 'flex-1 !w-full sm:!w-auto' : undefined}
          >
            {isSavingPromo
              ? 'Menerbitkan...'
              : editingId
                ? 'Simpan Promo'
                : 'Tambah Promo'}
          </Button>
          {editingId && (
            <Button
              type="button"
              disabled={isSavingPromo}
              onClick={resetForm}
              extraClasses="flex-1 bg-gray-600 !w-full sm:!w-auto"
            >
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
                disabled={isSavingPromo}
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
                disabled={isSavingPromo}
                extraClasses="bg-red-700"
                onClick={() => void handleDeletePromo(promo.id)}
              >
                Hapus
              </Button>
            </div>
          </div>
        ))}
        {!promos.length && (
          <p className="text-sm text-gray-400">Belum ada promo.</p>
        )}
      </section>

      {notice && <p role="status" className="text-sm text-gray-300">{notice}</p>}
    </div>
  )
}

export default PromoManagement
