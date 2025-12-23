'use client'

import React, { useState, useEffect } from 'react'
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  updateDoc,
  doc,
} from 'firebase/firestore'
import { firestoreDb } from '@/config/firebase'
import Input from '@/components/input'
import Button from '@/components/button'
import { useAppDispatch } from '@/hooks/useAppDispatch'

interface Promo {
  id: string
  name: string
  totalHour: number
  price: number
  promoCode?: string
}

const PromoManagement = () => {
  const [promos, setPromos] = useState<Promo[]>([])
  const [loading, setLoading] = useState(true)
  const [newPromo, setNewPromo] = useState({
    promoCode: '',
    name: '',
    totalHour: '',
    price: '',
  })
  const [editingPromo, setEditingPromo] = useState<Promo | null>(null)
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  useEffect(() => {
    setLoading(true)
    const fetchPromos = async () => {
      try {
        const promosRef = collection(firestoreDb, 'promos')
        const snapshot = await getDocs(promosRef)
        if (!snapshot.empty) {
          const promosArray = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<Promo, 'id'>),
          }))
          setPromos(promosArray)
        } else {
          setPromos([]) // Handle case where there are no promos
        }
      } catch (error) {
        console.error('Error fetching promos:', error)
        showErrorAlert('Gagal memuat data promo.')
      } finally {
        setLoading(false)
      }
    }
    fetchPromos()
  }, [])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setNewPromo((prev) => ({ ...prev, [name]: value }))
  }

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPromo.name || !newPromo.totalHour || !newPromo.price) {
      showErrorAlert('Semua field harus diisi.')
      return
    }

    try {
      const promoData = {
        name: newPromo.name,
        totalHour: Number(newPromo.totalHour),
        price: Number(newPromo.price),
      }
      const promosRef = collection(firestoreDb, 'promos')
      await addDoc(promosRef, promoData)
      setNewPromo({ name: '', totalHour: '', price: '', promoCode: '' })
      showSuccessAlert('Promo berhasil ditambahkan!')
    } catch (error) {
      console.error('Error creating promo:', error)
      showErrorAlert('Gagal menambahkan promo.')
    }
  }

  const handleDeletePromo = async (promoId: string) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus promo ini?')) return

    try {
      const promoRef = doc(firestoreDb, 'promos', promoId)
      await deleteDoc(promoRef)
      showSuccessAlert('Promo berhasil dihapus.')
    } catch (error) {
      console.error('Error deleting promo:', error)
      showErrorAlert('Gagal menghapus promo.')
    }
  }

  const handleUpdatePromo = async (promo: Promo) => {
    try {
      const promoRef = doc(firestoreDb, 'promos', promo.id)
      const { id, ...promoData } = promo
      await updateDoc(promoRef, promoData)
      setEditingPromo(null)
      showSuccessAlert('Promo berhasil diperbarui.')
    } catch (error) {
      console.error('Error updating promo:', error)
      showErrorAlert('Gagal memperbarui promo.')
    }
  }

  if (loading) {
    return <div>Loading promos...</div>
  }

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-accent-silver mb-6 text-2xl font-bold">
        Promo Management
      </h1>

      {/* Create Promo Form */}
      <form onSubmit={handleCreatePromo} className="mb-8 rounded-lg border p-4">
        <h2 className="text-accent-silver mb-4 text-xl font-semibold">
          Tambah Promo Baru
        </h2>
        <div className="mb-6">
          <p className="text-accent-silver text-sm">Promo untuk :</p>
          <div className="flex gap-2">
            <div
              className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${newPromo.promoCode === 'PS' ? 'bg-purple-500 text-white' : ''}`}
              onClick={() =>
                setNewPromo((prev) => ({ ...prev, promoCode: 'PS' }))
              }
            >
              <span className="text-xs font-semibold">PS</span>
            </div>
            <div
              className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${newPromo.promoCode === 'standard' ? 'bg-purple-500 text-white' : ''}`}
              onClick={() =>
                setNewPromo((prev) => ({ ...prev, promoCode: 'PS' }))
              }
            >
              <span className="text-xs font-semibold">standard</span>
            </div>
            <div
              className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${newPromo.promoCode === 'vip' ? 'bg-purple-500 text-white' : ''}`}
              onClick={() =>
                setNewPromo((prev) => ({ ...prev, promoCode: 'PS' }))
              }
            >
              <span className="text-xs font-semibold">VIP</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Input
            label="Nama Promo"
            name="name"
            value={newPromo.name}
            onChange={handleInputChange}
            placeholder="Contoh: Paket Begadang"
          />
          <Input
            label="Total Jam"
            name="totalHour"
            type="number"
            value={newPromo.totalHour}
            onChange={handleInputChange}
            placeholder="Contoh: 3"
          />
          <Input
            label="Harga"
            name="price"
            type="number"
            value={newPromo.price}
            onChange={handleInputChange}
            placeholder="Contoh: 35000"
          />
        </div>
        <Button type="submit">Tambah Promo</Button>
      </form>

      {/* Promo List */}
      <div className="space-y-4">
        <h2 className="text-accent-silver text-xl font-semibold">
          Daftar Promo
        </h2>
        {promos.map((promo) => (
          <div key={promo.id} className="rounded-lg border p-4">
            {editingPromo?.id === promo.id ? (
              // Edit View
              <div className="flex flex-col gap-4">
                <Input
                  label="Nama"
                  value={editingPromo.name}
                  onChange={(e) =>
                    setEditingPromo({ ...editingPromo, name: e.target.value })
                  }
                />
                <Input
                  label="Total Jam"
                  type="number"
                  value={editingPromo.totalHour}
                  onChange={(e) =>
                    setEditingPromo({
                      ...editingPromo,
                      totalHour: Number(e.target.value),
                    })
                  }
                />
                <Input
                  label="Harga"
                  type="number"
                  value={editingPromo.price}
                  onChange={(e) =>
                    setEditingPromo({
                      ...editingPromo,
                      price: Number(e.target.value),
                    })
                  }
                />
                <div className="flex gap-2">
                  <Button onClick={() => handleUpdatePromo(editingPromo)}>
                    Simpan
                  </Button>
                  <Button
                    onClick={() => setEditingPromo(null)}
                    className="bg-gray-500"
                  >
                    Batal
                  </Button>
                </div>
              </div>
            ) : (
              // Display View
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-white">{promo.name}</p>
                  <p className="text-sm text-gray-300">
                    {promo.totalHour} Jam - Rp{' '}
                    {promo.price.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditingPromo(promo)}
                    aria-label="Update Produk"
                    className="rounded-md border p-1 text-blue-500 hover:bg-blue-500/10"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth="1.5"
                      stroke="currentColor"
                      className="h-4 w-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDeletePromo(promo.id)}
                    aria-label="Hapus Produk"
                    className="rounded-md border p-1 text-red-500 hover:bg-red-500/10"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth="1.5"
                      stroke="currentColor"
                      className="h-4 w-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.134-2.033-2.134H8.033C6.91 2.75 6 3.704 6 4.884v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default PromoManagement
