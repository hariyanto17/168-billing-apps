import { getTables } from '@/services/tableService'
import { useEffect, useState } from 'react'
import {
  getPricingTiers,
  updatePricingTier,
} from '../../../services/pricingTierService'

interface PricingTier {
  id: string
  name: string
  fromHour: number
  toHour: number
  price: number
  tablePricingTiers: { table: { id: string; name: string } }[]
}

interface Table {
  id: string
  name: string
}

const PricingTierTableConnectPage = () => {
  const [tiers, setTiers] = useState<PricingTier[]>([])
  const [tables, setTables] = useState<Table[]>([])
  const [selectedTier, setSelectedTier] = useState<PricingTier | null>(null)
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([])

  useEffect(() => {
    getPricingTiers().then(setTiers)
    getTables().then(setTables)
  }, [])

  const handleSelectTier = (tier: PricingTier) => {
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
    await updatePricingTier(selectedTier.id, {
      ...selectedTier,
      tableIds: selectedTableIds,
    })
    getPricingTiers().then(setTiers)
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
