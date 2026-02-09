'use client'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { ProductManagement } from '@/utils/interface'
import { useState } from 'react'
import { useSelector } from 'react-redux'
import {
  useGetTablesQuery,
  useUpsertTableMutation,
  useUpdateTableMutation,
  type Table,
} from '@/lib/redux/api/tablesPromoApi'

interface PriceTier {
  from: string
  to: string
  price: number
}

const TableManagement = () => {
  const { data: tablesData = [], isLoading: loading } = useGetTablesQuery()
  const [upsertTable] = useUpsertTableMutation()
  const [updateTable] = useUpdateTableMutation()
  const { showSuccessAlert } = useAppDispatch()
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const [isLoading, setIsLoading] = useState(false)

  const [filterType, setFilterType] = useState<'ps' | 'vip2' | 'vip1'>('ps')

  // Convert API tables to local format
  const tables: ProductManagement[] = tablesData.map((t) => ({
    id: t.id,
    name: t.name,
    switch: t.switch,
    type: t.type,
    pricingTiers: t.pricingTiers,
  }))

  const generateTable = async () => {
    if (user?.role !== 'admin') return
    setIsLoading(true)
    try {
      for (let i = 0; i < 8; i++) {
        const tableId = `vip-1-${i + 1}`
        await upsertTable({
          id: tableId,
          name: `VIP 1 - ${i + 1}`,
          pricingTiers: [
            { from: '10:00', to: '18:00', price: 35000 },
            { from: '18:01', to: '02:00', price: 35000 },
          ],
          switch: i + 1,
          type: 'vip1',
        }).unwrap()
      }
      for (let i = 0; i < 8; i++) {
        const tableId = `vip-2-${i + 1}`
        await upsertTable({
          id: tableId,
          name: `VIP 2 - ${i + 1}`,
          pricingTiers: [
            { from: '10:00', to: '18:00', price: 35000 },
            { from: '18:01', to: '02:00', price: 35000 },
          ],
          switch: i + 1,
          type: 'vip2',
        }).unwrap()
      }
      for (let i = 0; i < 8; i++) {
        const tableId = `PS-${i + 1}`
        await upsertTable({
          id: tableId,
          name: `PS ${i + 1}`,
          pricingTiers: [
            { from: '10:00', to: '18:00', price: 15000 },
            { from: '18:01', to: '04:00', price: 15000 },
          ],
          switch: (i % 3) + 1,
          type: 'ps',
        }).unwrap()
      }
      showSuccessAlert('Tabel berhasil ditambahkan!')
    } finally {
      setIsLoading(false)
    }
  }

  const [localTables, setLocalTables] = useState<ProductManagement[]>([])

  // Update local state when data changes
  useState(() => {
    setLocalTables(tables)
  })

  const handlePriceChange = (
    tableId: string,
    tierIndex: number,
    field: keyof PriceTier,
    value: string | number
  ) => {
    setLocalTables((prevTables) =>
      prevTables.map((table) =>
        table.id === tableId
          ? {
              ...table,
              pricingTiers: table.pricingTiers.map((tier, index) =>
                index === tierIndex ? { ...tier, [field]: value } : tier
              ),
            }
          : table
      )
    )
  }

  const handleSavePrice = async (id: string) => {
    const tableToUpdate = localTables.find((table) => table.id === id)
    if (tableToUpdate && tableToUpdate.pricingTiers) {
      try {
        await updateTable({
          id,
          data: { pricingTiers: tableToUpdate.pricingTiers },
        }).unwrap()
        showSuccessAlert(
          `Harga untuk ${tableToUpdate.name} berhasil diperbarui!`
        )
      } catch (error) {
        console.error('Error updating table:', error)
      }
    }
  }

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
        {(localTables.length > 0 ? localTables : tables)
          .filter((table) => table.type === filterType)
          .map((table) => (
            <div key={table.id} className="rounded-lg border p-4 shadow-sm">
              <h2 className="text-accent-silver text-xl font-semibold">
                {table.name}
              </h2>
              <div className="mt-2 space-y-3">
                {table.pricingTiers.map((tier, index) => (
                  <div key={index} className="space-y-2 rounded border p-2">
                    <div className="flex items-center gap-2">
                      <Input
                        type="time"
                        value={tier.from}
                        onChange={(e) =>
                          handlePriceChange(
                            table.id,
                            index,
                            'from',
                            e.target.value
                          )
                        }
                      />
                      <span>-</span>
                      <Input
                        type="time"
                        value={tier.to}
                        onChange={(e) =>
                          handlePriceChange(
                            table.id,
                            index,
                            'to',
                            e.target.value
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="text-accent-silver text-sm">
                        Price (Rp)
                      </label>
                      <Input
                        type="number"
                        value={tier.price}
                        onChange={(e) =>
                          handlePriceChange(
                            table.id,
                            index,
                            'price',
                            Number(e.target.value)
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => handleSavePrice(table.id)}
                className="bg-primary-cta hover:bg-primary-cta/85 mt-4 w-full rounded px-4 py-2 text-white"
              >
                Save
              </button>
            </div>
          ))}
      </div>
    </div>
  )
}

export default TableManagement
