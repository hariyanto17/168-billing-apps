'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useForm } from '@/hooks/useForm'
// Removed useReservations import as the hook is deleted
import { RootState } from '@/lib/redux/store'
import { useState } from 'react'
import { useSelector } from 'react-redux'
import Input from '@/components/input'
import Modal from '@/components/modal'
import {
  useCreateReservationMutation,
  useUpdateReservationMutation,
  useDeleteReservationMutation,
  useGetReservationsQuery,
} from '@/lib/redux/api/reservationApi'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'

const ReservationComponents = () => {
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  // Fetch reservations from API
  const { data: reservationsResponse, isLoading: isLoadingReservations } =
    useGetReservationsQuery()
  const reservations = reservationsResponse?.data || []

  // Fetch tables to get tableId mapping
  const { data: tablesData } = useGetTablesQuery()
  const tables = tablesData?.data || []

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
    tableId: '',
    totalHours: '1',
    startTime: '10',
    autoTurnOn: true,
  })

  // Filter tables based on selected location
  const filteredTables = formData.location
    ? tables.filter((t) => t.type === formData.location)
    : []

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
        // Use tableId directly from form
        tableId: values.tableId,
        // Location from form selection
        location: values.location,
        startTime: Number(values.startTime),
        autoTurnOn: values.autoTurnOn,
        createBy: user.name,
      }

      // Validasi: check for reservation conflicts
      const tableId = reservationData.tableId
      if (!tableId) {
        showErrorAlert('Pilih meja terlebih dahulu')
        return
      }

      const selectedTable = tables.find((t) => t.id === tableId)
      const isConflict = reservations.some(
        (res) =>
          res.tableId === tableId &&
          res.startTime === reservationData.startTime &&
          res.location === reservationData.location &&
          res.id !== editingId
      )

      if (isConflict) {
        showErrorAlert(
          `${selectedTable?.name || 'Meja'} sudah dipesan pada jam ${reservationData.startTime}:00`
        )
        return
      }

      // Use API for both admin and employee
      if (editingId) {
        await updateReservation({
          id: editingId,
          data: reservationData,
        }).unwrap()
        showSuccessAlert('Reservasi berhasil diperbarui!')
      } else {
        await createReservation(reservationData).unwrap()
        showSuccessAlert('Reservasi berhasil ditambahkan!')
      }

      handleCloseModal()
    } catch (error) {
      console.error('Error saving reservation:', error)
      showErrorAlert('Gagal menyimpan reservasi. Silakan coba lagi.')
    }
  }

  const handleEdit = (item: any) => {
    setEditingId(item.id)
    // Find the table to get its type (location)
    const table = tables.find((t) => t.id === item.tableId)
    setFormData({
      customerName: item.customerName,
      phoneNumber: item.phoneNumber,
      location: table?.type || '',
      tableId: item.tableId,
      totalHours: String(item.totalHours),
      startTime: String(item.startTime),
      autoTurnOn: item.autoTurnOn || false,
    })
    setShowModal(true)
  }

  const handleDelete = async (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus reservasi ini?')) {
      try {
        await deleteReservation(id).unwrap()
        showSuccessAlert('Reservasi berhasil dihapus')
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

      {isLoadingReservations ? (
        <p className="text-white">Memuat reservasi...</p>
      ) : (
        <>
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
                      {res.location} - Meja{' '}
                      {res.table?.name || res.table?.switch || res.tableId}
                    </span>
                  </div>
                  <div className="space-y-1 text-sm text-gray-300">
                    <p>HP: {res.phoneNumber}</p>
                    <p>
                      Jam: {res.startTime}:00 ({res.totalHours} Jam)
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
        </>
      )}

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
              value={formData.location || ''}
              onChange={handleChange as any}
              className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              required
            >
              <option value="">Pilih Lokasi</option>
              <option value="ps">PS</option>
              <option value="vip1">VIP 1</option>
              <option value="vip2">VIP 2</option>
            </select>
          </div>
          <div>
            <label className="text-accent-silver mb-1 block">Meja</label>
            <select
              name="tableId"
              value={formData.tableId || ''}
              onChange={handleChange as any}
              className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              required
              disabled={!formData.location}
            >
              <option value="">
                {formData.location ? 'Pilih Meja' : 'Pilih Lokasi dulu'}
              </option>
              {filteredTables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name || `Meja ${table.switch}`}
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
