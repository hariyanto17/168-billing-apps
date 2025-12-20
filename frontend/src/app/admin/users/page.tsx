'use client'

import Button from '@/components/button'
import { firestoreDb } from '@/config/firebase'
import { collection, getDocs, query, doc, updateDoc } from 'firebase/firestore'
import { useState, useCallback, useEffect, useMemo } from 'react'

interface User {
  id: string
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
  createdAt: number
}

const Users = () => {
  const [showUserForm, setShowUserForm] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [currentUser, setCurrentUser] = useState<User | null>(null) // For editing
  const [users, setUsers] = useState<User[]>([])

  const fetchUsers = useCallback(async () => {
    setIsLoading(true)
    try {
      const usersCollection = collection(firestoreDb, 'users')
      const usersQuery = query(usersCollection)
      const querySnapshot = await getDocs(usersQuery)
      const fetchedUsers = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as User[]
      setUsers(fetchedUsers)
    } catch (error) {
      console.error('Error fetching users: ', error)
      // Handle error display to the user, e.g., via a toast notification
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const onEditUser = useCallback((updatedUser: User) => {
    setUsers((prevUsers) =>
      prevUsers.map((user) => (user.id === updatedUser.id ? updatedUser : user))
    )
  }, [])

  const onDeleteUser = useCallback((id: string) => {
    setUsers((prevUsers) => prevUsers.filter((user) => user.id !== id))
  }, [])

  const handleEditClick = (user: User) => {
    setCurrentUser(user) // Set current user for edit mode
    setShowUserForm(true)
  }

  const handleFormSubmit = async (user: User) => {
    if (!user.id) {
      console.error('User ID is missing. Cannot update.')
      return
    }
    try {
      const userRef = doc(firestoreDb, 'users', user.id)
      const { id, ...userData } = user
      await updateDoc(userRef, userData) // Update data di Firestore
      onEditUser(user) // Update state lokal
    } catch (error) {
      console.error('Error updating user: ', error)
    } finally {
      setShowUserForm(false)
      setCurrentUser(null)
    }
  }

  const handleFormCancel = () => {
    setShowUserForm(false)
    setCurrentUser(null)
  }

  const filterdUsers = useMemo(() => {
    if (users.length === 0) return []
    return users.filter((user) => !user.email.includes('hari'))
  }, [users])

  if (isLoading) {
    return (
      <div className="container mx-auto flex h-screen items-center justify-center py-8">
        <h1 className="text-gradient text-4xl font-bold">
          Memuat data pengguna...
        </h1>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-8">
      <h1 className="text-gradient mb-8 text-center text-4xl font-bold">
        Manajemen Pengguna
      </h1>

      <div className="overflow-x-auto rounded-lg bg-gray-800 shadow-lg">
        <table className="w-full table-auto text-left">
          <thead className="bg-gray-700">
            <tr>
              <th className="rounded-tl-lg p-4 text-sm font-semibold text-gray-300">
                Nama
              </th>
              <th className="p-4 text-sm font-semibold text-gray-300">Email</th>
              <th className="p-4 text-sm font-semibold text-gray-300">Role</th>
              <th className="p-4 text-sm font-semibold text-gray-300">
                Status
              </th>
              <th className="rounded-tr-lg p-4 text-sm font-semibold text-gray-300">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {filterdUsers.length > 0 ? (
              filterdUsers.map((user) => (
                <tr
                  key={user.id}
                  className="border-b border-gray-700 transition-colors duration-150 last:border-b-0 hover:bg-gray-700"
                >
                  <td className="p-4 text-gray-200">{user.name}</td>
                  <td className="p-4 text-gray-200">{user.email}</td>
                  <td className="p-4 text-gray-200 capitalize">{user.role}</td>
                  <td
                    className={`p-4 font-semibold ${user.isActive ? 'text-green-400' : 'text-red-400'} capitalize`}
                  >
                    {user.isActive ? 'Aktif' : 'Non-aktif'}
                  </td>
                  <td className="flex gap-2 p-4">
                    <button
                      onClick={() => handleEditClick(user)}
                      className="text-blue-400 transition-colors duration-200 hover:text-blue-300"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="p-4 text-center text-gray-400">
                  Tidak ada data pengguna.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* User Add/Edit Form Modal */}
      {showUserForm && (
        <UserForm
          user={currentUser!} // currentUser will not be null when form is shown
          onSubmit={handleFormSubmit}
          onCancel={handleFormCancel}
        />
      )}
    </div>
  )
}

// User Form Component (for Add/Edit) - NEW
interface UserFormProps {
  user: User
  onSubmit: (user: User) => void
  onCancel: () => void
}

const UserForm = ({ user, onSubmit, onCancel }: UserFormProps) => {
  const [formData, setFormData] = useState<Partial<User>>({
    name: user.name || '',
    email: user.email || '',
    role: user.role || 'employee',
    isActive: user.isActive ?? true,
  })
  const [errors, setErrors] = useState<Partial<User>>({})

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target
    const newValue =
      type === 'select-one' && name === 'isActive' ? value === 'true' : value
    setFormData((prev) => ({ ...prev, [name]: newValue }))
    setErrors((prev) => ({ ...prev, [name as keyof User]: undefined })) // Clear error on change
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const newErrors: Partial<User> = {}
    if (!formData.name) newErrors.name = 'Nama wajib diisi'

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }

    onSubmit({
      ...user,
      ...formData,
    } as User) // Cast to User after ensuring all properties are there
  }

  return (
    <div className="bg-opacity-75 fixed inset-0 z-50 flex items-center justify-center bg-black p-4">
      <div
        className="w-full max-w-md rounded-lg bg-gray-900 p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-gradient mb-6 text-center text-2xl font-bold">
          Edit Pengguna
        </h2>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="name"
              className="mb-1 block text-sm font-medium text-gray-300"
            >
              Nama:
            </label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className="w-full rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-400">{errors.name}</p>
            )}
          </div>
          <div>
            <label
              htmlFor="role"
              className="mb-1 block text-sm font-medium text-gray-300"
            >
              Role:
            </label>
            <select
              id="role"
              name="role"
              value={formData.role}
              onChange={handleChange}
              className="w-full rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
            >
              <option value="employee">Karyawan</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="isActive"
              className="mb-1 block text-sm font-medium text-gray-300"
            >
              Status:
            </label>
            <select
              id="isActive"
              name="isActive"
              value={String(formData.isActive)}
              onChange={handleChange}
              className="w-full rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
            >
              <option value="true">Aktif</option>
              <option value="false">Non-aktif</option>
            </select>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-gray-600 px-4 py-2 text-gray-300 transition duration-200 hover:bg-gray-700"
            >
              Batal
            </button>
            <Button type="submit">Simpan Perubahan</Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default Users
