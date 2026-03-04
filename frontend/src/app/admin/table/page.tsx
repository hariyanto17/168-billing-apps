'use client'
import Button from '@/components/button'
import InputSelect from '@/components/inputSelect'
import Modal from '@/components/modal'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import { useGetPricingTiersQuery } from '@/lib/redux/api/pricingTierApi'
import { useCreateTablePriceMutation } from '@/lib/redux/api/tablePrice'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'
import { Table } from '@shared-types/table'
import { useCallback, useMemo, useState } from 'react'

const TableManagement = () => {
  const {
    data: tablesResponse,
    isLoading: loading,
    isError: isGetTablesError,
    error: getTablesError,
    refetch,
  } = useGetTablesQuery()
  const {
    data: pricingTierData,
    isError: isGetPricingTierError,
    error: getPricingTierError,
  } = useGetPricingTiersQuery()
  const [createTablePrice] = useCreateTablePriceMutation()
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  const [filterType, setFilterType] = useState<'ps' | 'vip2' | 'vip1'>('ps')
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedTable, setSelectedTable] = useState<Table | null>(null)
  const [selectedPrice, setSelectedPrice] = useState<string | null>(null)

  useErrorHandler(
    isGetTablesError || isGetPricingTierError,
    getTablesError || getPricingTierError
  )

  const PriceList = useMemo(
    () => pricingTierData?.data || [],
    [pricingTierData]
  )

  const handleSavePrice = useCallback(() => {
    console.log('first', selectedTable, selectedPrice)
    if (selectedTable && selectedPrice) {
      createTablePrice({
        tableId: selectedTable.id,
        pricingTierId: selectedPrice,
      })
        .unwrap()
        .then(() => {
          showSuccessAlert('Harga berhasil ditambahkan ke meja.')
          setModalOpen(false)
          setSelectedTable(null)
          setSelectedPrice(null)
          refetch()
        })
        .catch((error) => {
          // Handle error if needed
          showErrorAlert('Failed to add price to table.')
          console.error('Failed to add price to table:', error)
        })
    }
  }, [
    createTablePrice,
    selectedTable,
    selectedPrice,
    showSuccessAlert,
    showErrorAlert,
  ])

  if (loading) {
    return <div>Loading tables...</div>
  }

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-accent-silver mb-4 text-2xl font-bold">
        Table Management
      </h1>
      <div className="mb-6 flex gap-4">
        {(['ps', 'vip1', 'vip2'] as const).map((type) => (
          <button
            key={type}
            onClick={() => setFilterType(type)}
            className={`rounded px-4 py-2 font-semibold transition-colors ${
              filterType === type
                ? 'bg-primary-cta text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {type === 'ps'
              ? 'PlayStation'
              : type === 'vip1'
                ? 'VIP 1'
                : type === 'vip2'
                  ? 'VIP 2'
                  : 'Billiard VIP'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {tablesResponse?.data
          .filter((table) => table.type === filterType)
          .map((table) => (
            <div key={table.id} className="rounded-lg border p-4 shadow-sm">
              <h2 className="text-accent-silver text-xl font-semibold">
                {table.name}
              </h2>
              <div className="mt-2 text-sm text-gray-400">
                Switch: {table.switch}
              </div>
              <div className="mt-2 text-sm text-gray-400">
                Type: {table.type}
              </div>
              {table.pricingTiers.length > 0 &&
                table.pricingTiers.map((price) => (
                  <div key={price.price} className="mt-2 text-sm text-gray-400">
                    {`${price.price}`}
                  </div>
                ))}

              <Button
                extraClasses="px-1 py-0.5 text-xs mt-2" // small button
                onClick={() => {
                  setSelectedTable(table)
                  setModalOpen(true)
                }}
              >
                Tambah Harga
              </Button>
            </div>
          ))}
      </div>
      <Modal show={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="p-4">
          <h2 className="mb-4 text-2xl font-bold">
            Manage Table: {selectedTable?.name}
          </h2>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              // TODO: handle submit logic
            }}
          >
            <div>
              <InputSelect
                label="Table"
                name="tableId"
                value={selectedPrice || ''}
                onChange={(e) => setSelectedPrice(e.target.value)}
                required
              >
                <option value="" disabled>
                  Pilih Harga
                </option>
                {PriceList?.map((price) => (
                  <option key={price.id} value={price.id}>
                    {`${price.name} ${price.price}`}
                  </option>
                ))}
              </InputSelect>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                extraClasses="px-3 py-1 text-sm"
                onClick={handleSavePrice}
              >
                Simpan
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  )
}

export default TableManagement
