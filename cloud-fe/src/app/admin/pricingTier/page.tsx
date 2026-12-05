'use client'

import Modal from '@/components/modal'
import CurrencyInput from '@/components/ui/CurrencyInput'
import DateTimePicker from '@/components/ui/DateTimePicker'
import {
  useGetLatestConfigurationQuery,
  useLazyGetLatestConfigurationQuery,
  usePublishConfigurationMutation,
} from '@/lib/redux/api/configurationApi'
import { PricingTier } from '@shared-types/pricingTier'
import { BillingTable } from '@shared-types/sync'
import { useCallback, useEffect, useRef, useState } from 'react'

interface PricingTierEditorProps {
  title: string
  pricingTiers: PricingTier[]
  disabled: boolean
  onAdd: () => void
  onUpdate: (index: number, field: keyof PricingTier, value: string) => void
  onRemove: (index: number) => void
}

const formatHourlyPrice = (price: number) =>
  `Rp ${price.toLocaleString('id-ID')}/jam`

const PricingTierEditor = ({
  title,
  pricingTiers,
  disabled,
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
        disabled={disabled}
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
          disabled={disabled}
          value={tier.from}
          onChange={(value) => {
            if (value) onUpdate(index, 'from', value)
          }}
        />
        <DateTimePicker
          mode="time"
          label="Selesai"
          required
          disabled={disabled}
          value={tier.to}
          onChange={(value) => {
            if (value) onUpdate(index, 'to', value)
          }}
        />
        <CurrencyInput
          label="Harga per jam"
          disabled={disabled}
          value={tier.price}
          min={0}
          onChange={(value) => onUpdate(index, 'price', String(value))}
        />
        <button
          type="button"
          disabled={disabled}
          className="self-end rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-400/20"
          onClick={() => onRemove(index)}
        >
          Hapus
        </button>
      </div>
    ))}
    {!pricingTiers.length && (
      <p className="text-sm text-gray-400">
        Belum ada tarif. Tambahkan tarif agar Local dapat menggunakannya.
      </p>
    )}
  </section>
)

const PricingTierAdminPage = () => {
  const {
    currentData: release,
    isFetching: loadingRelease,
    isError: releaseError,
  } = useGetLatestConfigurationQuery(undefined)
  const [fetchLatestConfiguration] = useLazyGetLatestConfigurationQuery()
  const [publishConfiguration] = usePublishConfigurationMutation()
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>([])
  const [tables, setTables] = useState<BillingTable[] | undefined>()
  const [editingTableId, setEditingTableId] = useState<string | null>(null)
  const [draftPricingTiers, setDraftPricingTiers] = useState<PricingTier[]>([])
  const [useCustomPricing, setUseCustomPricing] = useState(false)
  const [notice, setNotice] = useState('')
  const [configurationDirty, setConfigurationDirty] = useState(false)
  const [isAutoPublishing, setIsAutoPublishing] = useState(false)
  const [retryAttempt, setRetryAttempt] = useState(0)
  const publishInProgress = useRef(false)
  const configurationDirtyRef = useRef(false)

  useEffect(() => {
    if (configurationDirtyRef.current) return
    setPricingTiers(release?.configuration.pricingTiers ?? [])
    setTables(release?.configuration.tables)
  }, [release])

  const markConfigurationDirty = () => {
    configurationDirtyRef.current = true
    setConfigurationDirty(true)
    setRetryAttempt(0)
    setNotice('')
  }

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

  const updateDefaultTier = (
    index: number,
    field: keyof PricingTier,
    value: string
  ) => {
    setPricingTiers((current) => updateTier(current, index, field, value))
    markConfigurationDirty()
  }

  const openTablePricing = (table: BillingTable) => {
    setEditingTableId(table.id)
    setUseCustomPricing(table.pricingTiers !== undefined)
    setDraftPricingTiers(
      (table.pricingTiers ?? pricingTiers).map((tier) => ({ ...tier }))
    )
  }

  const saveTablePricing = () => {
    if (!editingTableId) {
      return
    }
    if (useCustomPricing && !draftPricingTiers.length) {
      setNotice('Tarif khusus harus memiliki sedikitnya satu rentang waktu.')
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
    markConfigurationDirty()
    setEditingTableId(null)
  }

  const editingTable = tables?.find((table) => table.id === editingTableId)
  const hasCustomTablePricing = tables?.some(
    (table) => table.pricingTiers !== undefined
  )
  const hasEmptyTableOverride = tables?.some(
    (table) => table.pricingTiers?.length === 0
  )

  const publishCurrentConfiguration = useCallback(
    async (attempt: number) => {
      if (publishInProgress.current) return
      publishInProgress.current = true
      setIsAutoPublishing(true)
      try {
        const latestRelease = await fetchLatestConfiguration(
          undefined,
          false
        ).unwrap()
        const currentTables = tables ?? latestRelease?.configuration.tables
        const published = await publishConfiguration({
          configuration: {
            pricingTiers,
            promos: latestRelease?.configuration.promos ?? [],
            ...(currentTables === undefined ? {} : { tables: currentTables }),
          },
        }).unwrap()
        setPricingTiers(published.configuration.pricingTiers)
        setTables(published.configuration.tables)
        configurationDirtyRef.current = false
        setConfigurationDirty(false)
        setRetryAttempt(0)
        setNotice(
          `Harga diterbitkan otomatis sebagai rilis #${published.version}; Local menyinkronkannya saat tersambung.`
        )
      } catch (error) {
        console.error('[Pricing] Failed to publish configuration:', error)
        if (attempt < 2) {
          setRetryAttempt(attempt + 1)
          setNotice(
            `Gagal menerbitkan harga. Mencoba ulang otomatis (${attempt + 1}/3).`
          )
        } else {
          setRetryAttempt(3)
          setNotice(
            'Rilis harga gagal dikonfirmasi setelah 3 percobaan. Periksa rilis aktif dan koneksi.'
          )
        }
      } finally {
        publishInProgress.current = false
        setIsAutoPublishing(false)
      }
    },
    [fetchLatestConfiguration, pricingTiers, publishConfiguration, tables]
  )

  useEffect(() => {
    if (
      !configurationDirty ||
      loadingRelease ||
      releaseError ||
      isAutoPublishing ||
      retryAttempt >= 3 ||
      !pricingTiers.length ||
      hasEmptyTableOverride
    ) {
      return
    }
    const delay = retryAttempt === 0 ? 900 : retryAttempt === 1 ? 3000 : 6000
    const timer = setTimeout(
      () => void publishCurrentConfiguration(retryAttempt),
      delay
    )
    return () => clearTimeout(timer)
  }, [
    configurationDirty,
    hasEmptyTableOverride,
    isAutoPublishing,
    loadingRelease,
    pricingTiers,
    publishCurrentConfiguration,
    releaseError,
    retryAttempt,
    tables,
  ])

  return (
    <div className="container mx-auto space-y-6 p-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-accent-silver text-2xl font-bold">
            Pengaturan Harga
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            Perubahan harga diterbitkan otomatis setelah pengeditan berhenti.
            Sesi aktif tetap menggunakan snapshot tarif saat dimulai.
          </p>
        </div>
      </div>

      {releaseError && (
        <p role="alert" className="text-red-300">
          Gagal memuat konfigurasi Local. Harga tidak dapat disimpan.
        </p>
      )}
      {release && (
        <p className="text-sm text-gray-400">
          Rilis aktif: #{release.version} —{' '}
          {new Date(release.publishedAt).toLocaleString('id-ID')}
        </p>
      )}
      {!loadingRelease && !release && !releaseError && (
        <p className="text-amber-300">
          Belum ada rilis konfigurasi. Tarif akan diterbitkan otomatis setelah
          ditambahkan.
        </p>
      )}

      <PricingTierEditor
        title="Tarif Default per Jam"
        pricingTiers={pricingTiers}
        disabled={loadingRelease || releaseError || isAutoPublishing}
        onAdd={() => {
          setPricingTiers((current) => [
            ...current,
            { from: '10:00', to: '22:00', price: 0 },
          ])
          markConfigurationDirty()
        }}
        onUpdate={updateDefaultTier}
        onRemove={(index) => {
          setPricingTiers((current) =>
            current.filter((_tier, tierIndex) => tierIndex !== index)
          )
          markConfigurationDirty()
        }}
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
              Meja tanpa tarif khusus mengikuti tarif default.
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
            Tarif khusus memerlukan Local BE versi terbaru agar dapat digunakan.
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
                          {!hasOverride ? ' · tarif default' : ''}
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
                    disabled={
                      loadingRelease || releaseError || isAutoPublishing
                    }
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

      {configurationDirty && (
        <p role="status" className="text-sm text-gray-300">
          {isAutoPublishing
            ? 'Menerbitkan perubahan harga...'
            : !pricingTiers.length
              ? 'Tambahkan setidaknya satu tarif default untuk menerbitkan perubahan.'
              : hasEmptyTableOverride
                ? 'Lengkapi rentang tarif khusus sebelum perubahan diterbitkan.'
                : retryAttempt >= 3
                  ? notice
                  : 'Perubahan harga akan diterbitkan otomatis.'}
        </p>
      )}
      {!configurationDirty && notice && (
        <p role="status" className="text-sm text-gray-300">
          {notice}
        </p>
      )}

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
                disabled={loadingRelease || releaseError || isAutoPublishing}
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
                  Ikuti tarif default
                </span>
              </button>
              <button
                type="button"
                disabled={
                  loadingRelease || releaseError || isAutoPublishing
                }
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
                disabled={loadingRelease || releaseError || isAutoPublishing}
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
                  Tarif default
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
                    Tarif default belum diatur.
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
                disabled={loadingRelease || releaseError || isAutoPublishing}
                onClick={() => setEditingTableId(null)}
                className="w-36 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:bg-white/5"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveTablePricing}
                disabled={
                  loadingRelease ||
                  releaseError ||
                  isAutoPublishing ||
                  (useCustomPricing && !draftPricingTiers.length)
                }
                className="w-36 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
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
