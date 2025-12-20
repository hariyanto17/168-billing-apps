'use client'
import Input from '@/components/input'
import { realtimeDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { PlaystationManagement, Table } from '@/utils/interface'
import { get, onValue, ref, set, update } from 'firebase/database'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

interface PriceTier {
  from: string
  to: string
  price: number
}

const TableManagement = () => {
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(true)
  const { showSuccessAlert } = useAppDispatch()
  const { currentUser: user } = useSelector((state: RootState) => state.user)

  const [filterType, setFilterType] = useState<'PS' | 'standard' | 'vip'>('PS')

  useEffect(() => {
    const tablesRef = ref(realtimeDb, 'tables')

    const initializeAndFetchTables = async () => {
      setLoading(true)
      const snapshot = await get(tablesRef)

      if (!snapshot.exists() && user?.role === 'admin') {
        const initialTablesData: {
          [key: string]: Omit<PlaystationManagement, 'id'>
        } = {}
        for (let i = 0; i < 8; i++) {
          const tableId = `PS-${i + 1}`
          initialTablesData[tableId] = {
            name: `PS ${i + 1}`,
            pricingTiers: [
              { from: '10:00', to: '18:00', price: 15000 },
              { from: '17:01', to: '04:00', price: 15000 },
            ],
            switch: (i % 3) + 1,
            type: 'PS',
          }
        }
        // // Generate Standard Billiard Tables
        // for (let i = 0; i < 8; i++) {
        //   const tableId = `STD-${i + 1}`
        //   initialTablesData[tableId] = {
        //     name: `Standard ${i + 1}`,
        //     pricingTiers: [
        //       { from: '10:00', to: '18:00', price: 30000 },
        //       { from: '18:01', to: '02:00', price: 40000 },
        //     ],
        //     deviceId: `ESP-STD-${i + 1}`,
        //     switch: 1,
        //     type: 'standard',
        //   }
        // }
        // // Generate VIP Billiard Tables
        // for (let i = 0; i < 8; i++) {
        //   const tableId = `VIP-${i + 1}`
        //   initialTablesData[tableId] = {
        //     name: `VIP ${i + 1}`,
        //     pricingTiers: [
        //       { from: '10:00', to: '18:00', price: 50000 },
        //       { from: '18:01', to: '02:00', price: 75000 },
        //     ],
        //     deviceId: `ESP-VIP-${i + 1}`,
        //     switch: 1,
        //     type: 'vip',
        //   }
        // }
        await set(tablesRef, initialTablesData)
      }
    }

    initializeAndFetchTables()

    const unsubscribe = onValue(tablesRef, (snapshot) => {
      const data = snapshot.val()
      if (data) {
        const tablesArray = Object.keys(data)
          .map((id) => ({ id, ...data[id] }))
          .sort((a, b) => a.name.localeCompare(b.name))
        setTables(tablesArray)
      }
      setLoading(false)
    })

    return () => {
      unsubscribe()
    }
  }, [user])

  const handlePriceChange = (
    tableId: string,
    tierIndex: number,
    field: keyof PriceTier,
    value: string | number
  ) => {
    setTables((prevTables) =>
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
    const tableToUpdate = tables.find((table) => table.id === id)
    if (tableToUpdate && tableToUpdate.pricingTiers) {
      const tableRef = ref(realtimeDb, `tables/${id}`)
      await update(tableRef, { pricingTiers: tableToUpdate.pricingTiers })
      showSuccessAlert(`Harga untuk ${tableToUpdate.name} berhasil diperbarui!`)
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
        {(['PS', 'standard', 'vip'] as const).map((type) => (
          <button
            key={type}
            onClick={() => setFilterType(type)}
            className={`rounded px-4 py-2 font-semibold transition-colors ${
              filterType === type
                ? 'bg-primary-cta text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {type === 'PS'
              ? 'PlayStation'
              : type === 'standard'
                ? 'Billiard Standard'
                : 'Billiard VIP'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {tables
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
