'use client'

import Button from '@/components/button'
import Modal from '@/components/modal'
import CurrencyInput from '@/components/ui/CurrencyInput'
import DateTimePicker from '@/components/ui/DateTimePicker'
import {
  useGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} from '@/lib/redux/api/configurationApi'
import { useGetBranchesQuery } from '@/lib/redux/api/usersApi'
import { PricingTier } from '@shared-types/pricingTier'
import { BillingTable } from '@shared-types/sync'
import { useEffect, useState } from 'react'

interface PricingTierEditorProps {
  title: string
  pricingTiers: PricingTier[]
  onAdd: () => void
  onUpdate: (index: number, field: keyof PricingTier, value: string) => void
  onRemove: (index: number) => void
}

const formatHourlyPrice = (price: number) =>
  `Rp ${price.toLocaleString('id-ID')}/jam`

const PricingTierEditor = ({
  title,
  pricingTiers,
  onAdd,
  onUpdate,
  onRemove,
}: PricingTierEditorProps) => (
  <section className="relative space-y-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-5 shadow-xl ring-1 shadow-black/25 ring-white/5">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-16 right-10 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl"
    />
    <div className="relative flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200/10 bg-cyan-300/10 text-cyan-200 shadow-inner shadow-cyan-300/10">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-6 w-6"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M12 7v5l3 2"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-300/75 uppercase">
            Pengaturan harga
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-white">{title}</h2>
        </div>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:border-cyan-200/50 hover:bg-cyan-300/20"
      >
        <span aria-hidden="true" className="text-lg leading-none">
          +
        </span>
        Tambah Tarif
      </button>
    </div>

    {pricingTiers.map((tier, index) => (
      <div
        key={`${index}-${tier.from}-${tier.to}`}
        className="relative grid gap-3 rounded-xl border border-white/10 bg-white/[0.035] p-4 shadow-inner shadow-black/10 transition hover:border-cyan-200/20 sm:grid-cols-[1fr_1fr_1fr_auto]"
      >
        <DateTimePicker
          mode="time"
          label="Mulai"
          required
          value={tier.from}
          onChange={(value) => {
            if (value) onUpdate(index, 'from', value)
          }}
        />
        <DateTimePicker
          mode="time"
          label="Selesai"
          required
          value={tier.to}
          onChange={(value) => {
            if (value) onUpdate(index, 'to', value)
          }}
        />
        <CurrencyInput
          label="Harga per jam"
          value={tier.price}
          min={0}
          onChange={(value) => onUpdate(index, 'price', String(value))}
        />
        <button
          type="button"
          className="self-end rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-400/20"
          onClick={() => onRemove(index)}
        >
          Hapus
        </button>
      </div>
    ))}
    {!pricingTiers.length && (
      <p className="text-sm text-gray-400">
        Belum ada tarif. Tambahkan tarif sebelum menerbitkan.
      </p>
    )}
  </section>
)

const PricingTierAdminPage = () => {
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
  const [publishConfiguration, { isLoading: isPublishing }] =
    usePublishConfigurationMutation()
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>([])
  const [tables, setTables] = useState<BillingTable[] | undefined>()
  const [editingTableId, setEditingTableId] = useState<string | null>(null)
  const [draftPricingTiers, setDraftPricingTiers] = useState<PricingTier[]>([])
  const [useCustomPricing, setUseCustomPricing] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!branchId && branches.length) setBranchId(branches[0].id)
  }, [branchId, branches])

  useEffect(() => {
    setPricingTiers(release?.configuration.pricingTiers ?? [])
    setTables(release?.configuration.tables)
  }, [branchId, release])

  const updateTier = (
    tiers: PricingTier[],
    index: number,
    field: keyof PricingTier,
    value: string
  ) => {
    return tiers.map((tier, tierIndex) =>
      tierIndex === index
        ? {
            ...tier,
            [field]: field === 'price' ? Number(value) : value,
          }
        : tier
    )
  }

  const updateBranchTier = (
    index: number,
    field: keyof PricingTier,
    value: string
  ) => {
    setPricingTiers((current) => updateTier(current, index, field, value))
  }

  const updateTableTier = (
    tableId: string,
    index: number,
    field: keyof PricingTier,
    value: string
  ) => {
    setTables((current) =>
      current?.map((table) =>
        table.id === tableId
          ? {
              ...table,
              pricingTiers: updateTier(
                table.pricingTiers ?? [],
                index,
                field,
                value
              ),
            }
          : table
      )
    )
  }

  const openTablePricing = (table: BillingTable) => {
    setEditingTableId(table.id)
    setUseCustomPricing(table.pricingTiers !== undefined)
    setDraftPricingTiers(
      (table.pricingTiers ?? pricingTiers).map((tier) => ({ ...tier }))
    )
  }

  const saveTablePricing = () => {
    if (!editingTableId || (useCustomPricing && !draftPricingTiers.length)) {
      return
    }

    setTables((current) =>
      current?.map((table) => {
        if (table.id !== editingTableId) return table
        if (useCustomPricing) {
          return {
            ...table,
            pricingTiers: draftPricingTiers.map((tier) => ({ ...tier })),
          }
        }
        const { pricingTiers: _pricingTiers, ...tableWithoutOverride } = table
        return tableWithoutOverride
      })
    )
    setEditingTableId(null)
  }

  const handlePublish = async () => {
    if (!branchId || pricingTiers.length === 0) return
    if (tables?.some((table) => table.pricingTiers?.length === 0)) {
      setNotice(
        'Setiap tarif khusus harus memiliki sedikitnya satu rentang waktu.'
      )
      return
    }
    try {
      const release = await publishConfiguration({
        branchId,
        configuration: {
          pricingTiers,
          promos: releaseForBranch?.configuration.promos ?? [],
          ...(tables === undefined ? {} : { tables }),
        },
      }).unwrap()
      setNotice(
        `Rilis konfigurasi #${release.version} berhasil dipublikasikan.`
      )
    } catch {
      setNotice('Gagal mempublikasikan konfigurasi harga.')
    }
  }

  const releaseForBranch = release
  const editingTable = tables?.find((table) => table.id === editingTableId)
  const hasCustomTablePricing = tables?.some(
    (table) => table.pricingTiers !== undefined
  )
  const hasEmptyTableOverride = tables?.some(
    (table) => table.pricingTiers?.length === 0
  )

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
            Perubahan diterbitkan sebagai konfigurasi baru dan tidak mengubah
            snapshot sesi aktif.
          </p>
        </div>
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

      <PricingTierEditor
        title="Tarif Default Cabang per Jam"
        pricingTiers={pricingTiers}
        onAdd={() =>
          setPricingTiers((current) => [
            ...current,
            { from: '10:00', to: '22:00', price: 0 },
          ])
        }
        onUpdate={updateBranchTier}
        onRemove={(index) =>
          setPricingTiers((current) =>
            current.filter((_tier, tierIndex) => tierIndex !== index)
          )
        }
      />

      <section className="space-y-5 rounded-2xl border border-white/10 bg-slate-950/45 p-5 shadow-xl shadow-black/20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-cyan-300/80 uppercase">
              Konfigurasi meja
            </p>
            <h2 className="mt-1 text-xl font-semibold text-white">
              Tarif Khusus Meja
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              Meja tanpa tarif khusus mengikuti tarif default cabang.
            </p>
          </div>
          {tables?.length ? (
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-gray-300">
              {tables.length} meja ·{' '}
              {
                tables.filter((table) => table.pricingTiers !== undefined)
                  .length
              }{' '}
              tarif khusus
            </span>
          ) : null}
        </div>
        {hasCustomTablePricing && (
          <p className="rounded border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-200">
            Pastikan Local BE sudah diperbarui sebelum menerbitkan tarif khusus
            agar konfigurasi dapat disinkronkan dan digunakan.
          </p>
        )}
        {!tables?.length && (
          <p className="text-sm text-gray-400">
            Daftar meja belum tersedia pada rilis konfigurasi ini.
          </p>
        )}
        {!!tables?.length && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {tables.map((table) => {
              const activeTiers = table.pricingTiers ?? pricingTiers
              const firstTier = activeTiers[0]
              const hasOverride = table.pricingTiers !== undefined

              return (
                <article
                  key={table.id}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-4 shadow-lg ring-1 shadow-black/25 ring-white/5 transition duration-200 hover:-translate-y-0.5 hover:border-cyan-300/30 hover:shadow-xl hover:shadow-cyan-950/30"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-14 -right-10 h-32 w-32 rounded-full bg-cyan-400/10 blur-3xl transition group-hover:bg-cyan-300/20"
                  />
                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200/10 bg-cyan-300/10 text-cyan-200 shadow-inner shadow-cyan-300/10">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          fill="none"
                          className="h-6 w-6"
                        >
                          <rect
                            x="3"
                            y="5"
                            width="18"
                            height="14"
                            rx="3"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <path
                            d="M6 8h12M6 16h12"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          <circle cx="8" cy="12" r="1.25" fill="currentColor" />
                          <circle
                            cx="12"
                            cy="12"
                            r="1.25"
                            fill="currentColor"
                          />
                          <circle
                            cx="16"
                            cy="12"
                            r="1.25"
                            fill="currentColor"
                          />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-white">
                          {table.name}
                        </h3>
                        <p className="text-xs text-gray-400">
                          Meja nomor {table.switch}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase ${
                        hasOverride
                          ? 'border-cyan-300/20 bg-cyan-300/10 text-cyan-200'
                          : 'border-slate-400/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      {hasOverride ? 'Khusus' : 'Default'}
                    </span>
                  </div>

                  <div className="relative mt-5 min-h-[72px] border-t border-white/8 pt-4">
                    {firstTier ? (
                      <>
                        <p className="text-lg font-semibold tracking-tight text-white">
                          {formatHourlyPrice(firstTier.price)}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {firstTier.from}–{firstTier.to}
                          {activeTiers.length > 1
                            ? ` · +${activeTiers.length - 1} rentang waktu`
                            : ''}
                          {!hasOverride ? ' · tarif cabang' : ''}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-400">
                        Tarif default belum tersedia
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openTablePricing(table)}
                    className="relative mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-200/15 bg-cyan-300/10 px-3 py-2.5 text-sm font-semibold text-cyan-100 transition hover:border-cyan-200/35 hover:bg-cyan-300/15 focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:outline-none"
                  >
                    {hasOverride ? 'Ubah tarif meja' : 'Atur tarif khusus'}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      className="h-4 w-4"
                    >
                      <path
                        d="M4 10h12m-5-5 5 5-5 5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </article>
              )
            })}
          </div>
        )}
        {hasEmptyTableOverride && (
          <p role="alert" className="text-sm text-red-300">
            Setiap tarif khusus harus memiliki sedikitnya satu rentang waktu.
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          extraClasses="!w-auto !text-sm"
          disabled={
            isPublishing ||
            loadingRelease ||
            !branchId ||
            pricingTiers.length === 0 ||
            hasEmptyTableOverride
          }
          onClick={handlePublish}
        >
          {isPublishing ? 'Menerbitkan...' : 'Terbitkan Rilis Harga'}
        </Button>
        {notice && (
          <p role="status" className="text-sm text-gray-300">
            {notice}
          </p>
        )}
      </div>

      <Modal
        show={editingTableId !== null}
        onClose={() => setEditingTableId(null)}
        ariaLabel={
          editingTable
            ? `Pengaturan tarif ${editingTable.name}`
            : 'Pengaturan tarif meja'
        }
        extraClasses="flex h-full flex-col overflow-y-auto"
      >
        {editingTable && (
          <div className="space-y-5">
            <div className="flex items-start gap-3 border-b border-white/10 pb-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200/10 bg-cyan-300/10 text-cyan-200">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                >
                  <rect
                    x="3"
                    y="5"
                    width="18"
                    height="14"
                    rx="3"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <circle cx="8" cy="12" r="1.25" fill="currentColor" />
                  <circle cx="12" cy="12" r="1.25" fill="currentColor" />
                  <circle cx="16" cy="12" r="1.25" fill="currentColor" />
                </svg>
              </span>
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-cyan-300/80 uppercase">
                  Pengaturan harga
                </p>
                <h2 className="mt-1 text-xl font-semibold text-white">
                  {editingTable.name}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  Atur tarif per jam berdasarkan rentang waktu.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={!useCustomPricing}
                onClick={() => setUseCustomPricing(false)}
                className={`rounded-xl border p-3 text-left transition ${
                  !useCustomPricing
                    ? 'border-cyan-300/40 bg-cyan-300/10 text-white shadow-lg shadow-cyan-950/20'
                    : 'border-white/10 bg-white/[0.03] text-gray-300 hover:bg-white/[0.06]'
                }`}
              >
                <span className="block text-sm font-semibold">
                  Tarif default
                </span>
                <span className="mt-1 block text-xs text-gray-400">
                  Ikuti tarif cabang
                </span>
              </button>
              <button
                type="button"
                aria-pressed={useCustomPricing}
                onClick={() => {
                  setUseCustomPricing(true)
                  if (!draftPricingTiers.length) {
                    setDraftPricingTiers(
                      pricingTiers.map((tier) => ({ ...tier }))
                    )
                  }
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  useCustomPricing
                    ? 'border-cyan-300/40 bg-cyan-300/10 text-white shadow-lg shadow-cyan-950/20'
                    : 'border-white/10 bg-white/[0.03] text-gray-300 hover:bg-white/[0.06]'
                }`}
              >
                <span className="block text-sm font-semibold">
                  Tarif khusus
                </span>
                <span className="mt-1 block text-xs text-gray-400">
                  Atur harga meja ini
                </span>
              </button>
            </div>

            {useCustomPricing ? (
              <PricingTierEditor
                title="Rentang waktu"
                pricingTiers={draftPricingTiers}
                onAdd={() =>
                  setDraftPricingTiers((current) => [
                    ...current,
                    { from: '10:00', to: '22:00', price: 0 },
                  ])
                }
                onUpdate={(index, field, value) =>
                  setDraftPricingTiers((current) =>
                    updateTier(current, index, field, value)
                  )
                }
                onRemove={(index) =>
                  setDraftPricingTiers((current) =>
                    current.filter((_tier, tierIndex) => tierIndex !== index)
                  )
                }
              />
            ) : (
              <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="text-sm font-semibold text-gray-200">
                  Tarif default cabang
                </h3>
                {pricingTiers.length ? (
                  pricingTiers.map((tier, index) => (
                    <div
                      key={`${tier.from}-${tier.to}-${index}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="text-gray-400">
                        {tier.from}–{tier.to}
                      </span>
                      <span className="font-medium text-white">
                        {formatHourlyPrice(tier.price)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-amber-200">
                    Tarif default cabang belum diatur.
                  </p>
                )}
              </div>
            )}

            {useCustomPricing && !draftPricingTiers.length && (
              <p role="alert" className="text-sm text-red-300">
                Tambahkan setidaknya satu rentang tarif untuk meja ini.
              </p>
            )}

            <div className="flex justify-end gap-3 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setEditingTableId(null)}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:bg-white/5"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveTablePricing}
                disabled={useCustomPricing && !draftPricingTiers.length}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Simpan tarif
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default PricingTierAdminPage
