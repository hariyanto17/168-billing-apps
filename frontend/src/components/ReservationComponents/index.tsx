'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useForm } from '@/hooks/useForm'
import useReservations from '@/hooks/useReservations'
import { RootState } from '@/lib/redux/store'
import { useState } from 'react'
import { useSelector } from 'react-redux'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  updateDoc,
} from 'firebase/firestore'
import { firestoreDb } from '@/config/firebase'
import Input from '@/components/input'
import Modal from '@/components/modal'
import {
  useCreateReservationMutation,
  useUpdateReservationMutation,
  useDeleteReservationMutation,
} from '@/lib/redux/api/tablesPromoApi'

const ReservationComponents = () => {
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  const { reservations, fetchReservations } = useReservations()
  const [createReservation] = useCreateReservationMutation()
  const [updateReservation] = useUpdateReservationMutation()
  const [deleteReservation] = useDeleteReservationMutation()

  const {
    formData,
    handleChange,
    handleSubmit,
    isSubmitting,
    resetForm,
    setFormData,
  } = useForm({
    customerName: '',
    phoneNumber: '',
    location: '',
    tableNumber: '1',
    totalHours: '1',
    startTime: '10',
    autoTurnOn: true,
  })

  const submitReservation = async (values: typeof formData) => {
    try {
      if (!user) {
        alert('Anda harus login terlebih dahulu')
        return
      }

      const reservationData = {
        customerName: values.customerName,
        totalHours: Number(values.totalHours),
        phoneNumber: values.phoneNumber,
        tableNumber: Number(values.tableNumber),
        location: values.location,
        startTime: Number(values.startTime),
        autoTurnOn: values.autoTurnOn,
        createBy: user.name,
        createdAt: new Date(),
      }

      // add validasi di sini, jika suda ada data untuk meja dan jam yang sama, tampilkan alert dan batalkan penyimpanan
      const isConflict = reservations.some(
        (res) =>
          res.tableNumber === reservationData.tableNumber &&
          res.startTime === reservationData.startTime &&
          res.location === reservationData.location &&
          res.id !== editingId
      )

      if (isConflict) {
        showErrorAlert(
          `Meja ${reservationData.tableNumber} sudah dipesan pada jam ${reservationData.startTime}:00`
        )
        return
      }

      // Employee: use RTK Query mutation
      if (user.role === 'employee') {
        if (editingId) {
          const { createdAt, ...updateData } = reservationData
          await updateReservation({
            id: editingId,
            data: updateData,
          }).unwrap()
          showSuccessAlert('Reservasi berhasil diperbarui!')
        } else {
          await createReservation(reservationData).unwrap()
          showSuccessAlert('Reservasi berhasil ditambahkan!')
        }
      }
      // Admin: use Firestore
      else if (user.role === 'admin') {
        if (editingId) {
          const docRef = doc(firestoreDb, 'reservations', editingId)
          const { createdAt, ...updateData } = reservationData
          await updateDoc(docRef, updateData)
          showSuccessAlert('Reservasi berhasil diperbarui!')
        } else {
          const reservationsRef = collection(firestoreDb, 'reservations')
          await addDoc(reservationsRef, reservationData)
          showSuccessAlert('Reservasi berhasil ditambahkan!')
        }
      }

      fetchReservations()
      handleCloseModal()
    } catch (error) {
      console.error('Error saving reservation:', error)
      showErrorAlert('Gagal menyimpan reservasi. Silakan coba lagi.')
    }
  }

  const handleEdit = (item: any) => {
    setEditingId(item.id)
    setFormData({
      customerName: item.customerName,
      phoneNumber: item.phoneNumber,
      location: item.location,
      tableNumber: String(item.tableNumber),
      totalHours: String(item.totalHours),
      startTime: String(item.startTime),
      autoTurnOn: item.autoTurnOn || false,
    })
    setShowModal(true)
  }

  const handleDelete = async (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus reservasi ini?')) {
      try {
        // Employee: use RTK Query mutation
        if (user?.role === 'employee') {
          await deleteReservation(id).unwrap()
        }
        // Admin: use Firestore
        else if (user?.role === 'admin') {
          await deleteDoc(doc(firestoreDb, 'reservations', id))
        }

        showSuccessAlert('Reservasi berhasil dihapus')
        fetchReservations()
      } catch (error) {
        console.error('Error deleting reservation:', error)
        showErrorAlert('Gagal menghapus reservasi')
      }
    }
  }

  const handleCloseModal = () => {
    setShowModal(false)
    setEditingId(null)
    resetForm()
  }

  return (
    <div className="p-4">
      <h1 className="text-accent-silver mb-4 text-2xl font-bold">
        Halaman Reservasi
      </h1>
      <button
        onClick={() => setShowModal(true)}
        className="mb-4 rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600"
      >
        Tambah Reservasi
      </button>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reservations &&
          reservations.map((res) => (
            <div
              key={res.id}
              className="rounded-lg bg-gray-800 p-4 shadow-md transition-all hover:shadow-xl"
            >
              <div className="mb-2 flex justify-between">
                <h3 className="text-lg font-bold text-white">
                  {res.customerName}
                </h3>
                <span className="rounded bg-gray-700 px-2 py-1 text-xs text-gray-300">
                  {res.location} - Meja {res.tableNumber}
                </span>
              </div>
              <div className="space-y-1 text-sm text-gray-300">
                <p>HP: {res.phoneNumber}</p>
                <p>
                  Jam: {res.startTime}:00 ({res.totalHour} Jam)
                </p>
                <p>
                  Auto Turn On:{' '}
                  <span
                    className={
                      res.autoTurnOn ? 'text-green-400' : 'text-red-400'
                    }
                  >
                    {res.autoTurnOn ? 'Ya' : 'Tidak'}
                  </span>
                </p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => handleEdit(res)}
                  className="flex-1 rounded bg-yellow-400 px-3 py-1 text-sm text-white hover:bg-yellow-500"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(res.id)}
                  className="flex-1 rounded bg-red-400 px-3 py-1 text-sm text-white hover:bg-red-500"
                >
                  Hapus
                </button>
              </div>
            </div>
          ))}
      </div>

      <Modal
        show={showModal}
        onClose={handleCloseModal}
        extraClasses="flex flex-col flex-1 h-full"
      >
        <h1 className="text-accent-silver mb-4 text-2xl font-bold">
          {editingId ? 'Edit Data Reservasi' : 'Input Data Reservasi'}
        </h1>
        <form
          className="max-w-md space-y-4"
          onSubmit={handleSubmit(submitReservation)}
        >
          <div>
            <label className="text-accent-silver mb-1 block">Nama</label>
            <Input
              type="text"
              name="customerName"
              value={formData.customerName}
              onChange={handleChange}
              required
            />
          </div>
          <div>
            <label className="text-accent-silver mb-1 block">
              Nomor Handphone
            </label>
            <Input
              type="tel"
              name="phoneNumber"
              value={formData.phoneNumber}
              onChange={handleChange}
              required
            />
          </div>
          <div>
            <label className="text-accent-silver mb-1 block">Lokasi</label>
            <select
              name="location"
              value={formData.location}
              onChange={handleChange as any}
              className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Pilih Lokasi</option>
              <option value="PS">PS</option>
              <option value="vip1">VIP 1</option>
              <option value="vip2">VIP 2</option>
            </select>
          </div>
          <div>
            <label className="text-accent-silver mb-1 block">Meja</label>
            <select
              name="tableNumber"
              value={formData.tableNumber}
              onChange={handleChange as any}
              className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((meja) => (
                <option key={meja} value={meja}>
                  meja {meja}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-accent-silver mb-1 block">Total Jam</label>
            <select
              name="totalHours"
              value={formData.totalHours}
              onChange={handleChange as any}
              className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {[1, 2, 3, 4, 5].map((jam) => (
                <option key={jam} value={jam}>
                  {jam} Jam
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-accent-silver mb-1 block">Jam Mulai</label>
            <select
              name="startTime"
              value={formData.startTime}
              onChange={handleChange as any}
              className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {[...Array(14)].map((_, index) => {
                const hour = index + 10
                return (
                  <option key={hour} value={hour}>
                    {hour}:00
                  </option>
                )
              })}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <div
              className={`border-accent-silver flex h-6 w-12 rounded-full border p-0.5 ${formData.autoTurnOn ? 'justify-end' : 'justify-start'}`}
              onClick={() =>
                setFormData((prev) => ({
                  ...prev,
                  autoTurnOn: !prev.autoTurnOn,
                }))
              }
            >
              <div
                className={`h-4 w-4 rounded-full ${formData.autoTurnOn ? 'bg-blue-500' : 'bg-gray-500'}`}
              />
            </div>
            <label htmlFor="autoTurnOn" className="text-accent-silver">
              Auto Turn On
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 disabled:bg-gray-400"
          >
            {isSubmitting ? 'Menyimpan...' : 'Simpan'}
          </button>
        </form>
      </Modal>
    </div>
  )
}

export default ReservationComponents
