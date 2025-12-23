'use client'

import React, { useState } from 'react'
import { getAuth } from 'firebase/auth'
import { getFirestore, collection, addDoc } from 'firebase/firestore'
import { firestoreDb } from '@/config/firebase'
import { useSelector } from 'react-redux'
import { RootState } from '@/lib/redux/store'
import { useAppDispatch } from '@/hooks/useAppDispatch'

const Reservation = () => {
  const [nama, setNama] = useState('')
  const [totalJam, setTotalJam] = useState('')
  const [nomorHandphone, setNomorHandphone] = useState('')
  const [loading, setLoading] = useState(false)
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      if (!user) {
        alert('Anda harus login terlebih dahulu')
        setLoading(false)
        return
      }

      const reservationData = {
        nama,
        totalJam: Number(totalJam),
        nomorHandphone,
        nomorMeja: null,
        createBy: user.name,
      }

      const reservationsRef = collection(firestoreDb, 'reservations')
      await addDoc(reservationsRef, reservationData)

      showSuccessAlert('Promo berhasil ditambahkan!')
      setNama('')
      setTotalJam('')
      setNomorHandphone('')
    } catch (error) {
      console.error('Error saving reservation:', error)
      showErrorAlert('Gagal menambahkan promo. Silakan coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-4">
      <h1 className="mb-4 text-2xl font-bold">Input Data Reservasi</h1>
      <form onSubmit={handleSubmit} className="max-w-md space-y-4">
        <div>
          <label className="mb-1 block">Nama</label>
          <input
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            className="w-full rounded border p-2"
            required
          />
        </div>
        <div>
          <label className="mb-1 block">Total Jam</label>
          <input
            type="number"
            value={totalJam}
            onChange={(e) => setTotalJam(e.target.value)}
            className="w-full rounded border p-2"
            required
          />
        </div>
        <div>
          <label className="mb-1 block">Nomor Handphone</label>
          <input
            type="tel"
            value={nomorHandphone}
            onChange={(e) => setNomorHandphone(e.target.value)}
            className="w-full rounded border p-2"
            required
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 disabled:bg-gray-400"
        >
          {loading ? 'Menyimpan...' : 'Simpan'}
        </button>
      </form>
    </div>
  )
}

export default Reservation
