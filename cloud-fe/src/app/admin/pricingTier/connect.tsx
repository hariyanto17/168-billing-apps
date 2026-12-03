import { useEffect, useState } from 'react'
import {
  useGetPricingTiersQuery,
  useUpdatePricingTierMutation,
} from '@/lib/redux/api/pricingTierApi'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'

interface Table {
  id: string
  name: string
}

interface PricingTierWithTables {
  id: string
  name: string
  fromHour: number
  toHour: number
  price: number
  tablePricingTiers?: { table: { id: string; name: string } }[]
}

const PricingTierTableConnectPage = () => {
  const [tiers, setTiers] = useState<PricingTierWithTables[]>([])
  const [tables, setTables] = useState<Table[]>([])
  const [selectedTier, setSelectedTier] =
    useState<PricingTierWithTables | null>(null)
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([])

  const { data: tiersData } = useGetPricingTiersQuery()
  const { data: tablesData } = useGetTablesQuery()
  const [updatePricingTier] = useUpdatePricingTierMutation()

  useEffect(() => {
    if (tiersData?.data) {
      setTiers(tiersData.data as PricingTierWithTables[])
    }
    if (tablesData?.data) {
      setTables(tablesData.data)
    }
  }, [tiersData, tablesData])

  const handleSelectTier = (tier: PricingTierWithTables) => {
    setSelectedTier(tier)
    setSelectedTableIds(tier.tablePricingTiers.map((tp) => tp.table.id))
  }

  const handleToggleTable = (tableId: string) => {
    setSelectedTableIds((ids) =>
      ids.includes(tableId)
        ? ids.filter((id) => id !== tableId)
        : [...ids, tableId]
    )
  }

  const handleSave = async () => {
    if (!selectedTier) return
    await updatePricingTier({
      id: selectedTier.id,
      data: {
        ...selectedTier,
        tableIds: selectedTableIds,
      },
    }).unwrap()
  }

  return (
    <div>
      <h2>Hubungkan Pricing Tier dengan Meja</h2>
      <div>
        <label>Pilih Pricing Tier:</label>
        <select
          value={selectedTier?.id || ''}
          onChange={(e) => {
            const tier = tiers.find((t) => t.id === e.target.value)
            if (tier) handleSelectTier(tier)
          }}
        >
          <option value="">-- Pilih --</option>
          {tiers.map((tier) => (
            <option key={tier.id} value={tier.id}>
              {tier.name}
            </option>
          ))}
        </select>
      </div>
      {selectedTier && (
        <div>
          <h3>Meja yang terhubung:</h3>
          {tables.map((table) => (
            <div key={table.id}>
              <label>
                <input
                  type="checkbox"
                  checked={selectedTableIds.includes(table.id)}
                  onChange={() => handleToggleTable(table.id)}
                />
                {table.name}
              </label>
            </div>
          ))}
          <button onClick={handleSave}>Simpan</button>
        </div>
      )}
    </div>
  )
}

export default PricingTierTableConnectPage
