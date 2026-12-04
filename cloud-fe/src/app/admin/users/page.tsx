'use client'

import Button from '@/components/button'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  Branch,
  User,
  UserMutationRequest,
  useCreateDeviceEnrollmentMutation,
  useCreateUserMutation,
  useGetDevicesQuery,
  useGetAllUsersQuery,
  useGetBranchesQuery,
  useResetUserPasswordMutation,
  useRevokeDeviceMutation,
  useUpdateUserMutation,
} from '@/lib/redux/api/usersApi'
import { useState } from 'react'

type CredentialNotice = {
  label: string
  value: string
  expiresInMinutes: number
} | null

const Users = () => {
  const [editingUser, setEditingUser] = useState<User | null | undefined>()
  const [notice, setNotice] = useState<CredentialNotice>(null)
  const [deviceBranchId, setDeviceBranchId] = useState('')
  const { data: users = [], isLoading, error: usersError } = useGetAllUsersQuery()
  const { data: branches = [], isLoading: branchesLoading } = useGetBranchesQuery()
  const { data: devices = [], error: devicesError } = useGetDevicesQuery()
  const [createUser, { isLoading: isCreating }] = useCreateUserMutation()
  const [updateUser] = useUpdateUserMutation()
  const [resetPassword] = useResetUserPasswordMutation()
  const [createEnrollment, { isLoading: isEnrolling }] =
    useCreateDeviceEnrollmentMutation()
  const [revokeDevice] = useRevokeDeviceMutation()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()

  const handleSave = async (value: UserMutationRequest) => {
    try {
      if (editingUser) {
        await updateUser({ globalUserId: editingUser.id, user: value }).unwrap()
        showSuccessAlert('Perubahan pengguna disimpan.')
      } else {
        const result = await createUser({
          ...value,
          activationBranchId: value.branchIds[0],
        }).unwrap()
        setNotice({
          label: 'Kode aktivasi pengguna (hanya ditampilkan sekali)',
          value: result.activationToken,
          expiresInMinutes: result.activationExpiresInMinutes,
        })
        showSuccessAlert('Pengguna dibuat. Simpan kode aktivasi dengan aman.')
      }
      setEditingUser(undefined)
    } catch (error) {
      showErrorAlert('Pengguna tidak dapat disimpan. Periksa akses organisasi dan cabang.')
      console.error('[Users] Save failed:', error)
    }
  }

  const handlePasswordReset = async (user: User) => {
    const branchId = user.grants.find((grant) => grant.active)?.branchId
    if (!branchId) {
      showErrorAlert('Pengguna tidak memiliki akses cabang aktif.')
      return
    }
    try {
      const result = await resetPassword({
        globalUserId: user.id,
        branchId,
      }).unwrap()
      setNotice({
        label: `Kode reset aktivasi untuk ${user.email}`,
        value: result.activationToken,
        expiresInMinutes: result.activationExpiresInMinutes,
      })
    } catch (error) {
      showErrorAlert('Kode reset tidak dapat diterbitkan.')
      console.error('[Users] Password reset failed:', error)
    }
  }

  const handleDeviceEnrollment = async () => {
    if (!deviceBranchId) {
      showErrorAlert('Pilih cabang untuk perangkat.')
      return
    }
    try {
      const result = await createEnrollment({ branchId: deviceBranchId }).unwrap()
      setNotice({
        label: 'Kode enrollment perangkat (hanya ditampilkan sekali)',
        value: result.enrollmentCode,
        expiresInMinutes: result.expiresInMinutes,
      })
    } catch (error) {
      showErrorAlert('Kode enrollment perangkat tidak dapat diterbitkan.')
      console.error('[Users] Device enrollment issuance failed:', error)
    }
  }

  const handleDeviceRevocation = async (deviceId: string) => {
    if (!window.confirm('Cabut akses perangkat ini? Perubahan diterapkan saat Local tersambung kembali.')) {
      return
    }
    try {
      await revokeDevice({ deviceId }).unwrap()
      showSuccessAlert('Akses perangkat dicabut.')
    } catch (error) {
      showErrorAlert('Akses perangkat tidak dapat dicabut.')
      console.error('[Users] Device revocation failed:', error)
    }
  }

  if (isLoading || branchesLoading) {
    return <p className="p-8 text-center text-gray-200">Memuat pengguna dan cabang...</p>
  }

  return (
    <div className="container mx-auto space-y-8 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-gradient text-4xl font-bold">Manajemen Pengguna</h1>
        <Button type="button" onClick={() => setEditingUser(null)}>
          Tambah pengguna
        </Button>
      </header>

      {usersError && (
        <div role="alert" className="rounded bg-red-900/60 p-4 text-red-100">
          Tidak dapat memuat pengguna. Pastikan administrator Cloud sudah dipetakan
          ke organisasi.
        </div>
      )}

      {notice && (
        <section className="space-y-2 rounded-lg border border-amber-500 bg-amber-950/50 p-4">
          <div className="flex justify-between gap-3">
            <h2 className="font-semibold text-amber-100">{notice.label}</h2>
            <button type="button" onClick={() => setNotice(null)} aria-label="Tutup">
              Tutup
            </button>
          </div>
          <p className="text-sm text-amber-100">
            Berlaku {notice.expiresInMinutes} menit. Berikan secara aman; token
            tidak disimpan atau dicatat oleh aplikasi.
          </p>
          <code className="block overflow-x-auto rounded bg-black p-3 text-white">
            {notice.value}
          </code>
        </section>
      )}

      <section className="rounded-lg bg-gray-800 p-5">
        <h2 className="mb-3 text-xl font-semibold text-white">Enrollment perangkat Local</h2>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Cabang perangkat"
            className="rounded bg-gray-700 p-2 text-white"
            value={deviceBranchId}
            onChange={(event) => setDeviceBranchId(event.target.value)}
          >
            <option value="">Pilih cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} — {branch.name}
              </option>
            ))}
          </select>
          <Button type="button" disabled={isEnrolling} onClick={handleDeviceEnrollment}>
            {isEnrolling ? 'Menerbitkan...' : 'Terbitkan kode perangkat'}
          </Button>
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-gray-800 p-5">
        <h2 className="text-xl font-semibold text-white">Perangkat terdaftar</h2>
        {devicesError && (
          <p role="alert" className="text-red-200">
            Daftar perangkat tidak dapat dimuat.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-gray-100">
            <thead className="bg-gray-700 text-gray-300">
              <tr>
                <th className="p-3">Perangkat</th>
                <th className="p-3">Cabang</th>
                <th className="p-3">Status</th>
                <th className="p-3">Terakhir tersambung</th>
                <th className="p-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((device) => (
                <tr key={device.id} className="border-b border-gray-700">
                  <td className="p-3">{device.label}</td>
                  <td className="p-3">{device.branchCode} — {device.branchName}</td>
                  <td className="p-3 capitalize">{device.status}</td>
                  <td className="p-3">
                    {device.lastSeenAt
                      ? new Date(device.lastSeenAt).toLocaleString()
                      : 'Belum pernah tersambung'}
                  </td>
                  <td className="p-3">
                    {device.status !== 'revoked' && (
                      <button
                        type="button"
                        className="text-red-300"
                        onClick={() => void handleDeviceRevocation(device.id)}
                      >
                        Cabut akses
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!devices.length && !devicesError && (
                <tr>
                  <td colSpan={5} className="p-3 text-center text-gray-400">
                    Belum ada perangkat terdaftar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="overflow-x-auto rounded-lg bg-gray-800 shadow-lg">
        <table className="w-full text-left">
          <thead className="bg-gray-700 text-gray-300">
            <tr>
              <th className="p-4">Nama</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
              <th className="p-4">Cabang</th>
              <th className="p-4">Status</th>
              <th className="p-4">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b border-gray-700 text-gray-100">
                <td className="p-4">{user.name}</td>
                <td className="p-4">{user.email}</td>
                <td className="p-4 capitalize">{user.role}</td>
                <td className="p-4">
                  {user.grants
                    .filter((grant) => grant.active)
                    .map(
                      (grant) =>
                        branches.find((branch) => branch.id === grant.branchId)?.code ??
                        grant.branchId
                    )
                    .join(', ') || '—'}
                </td>
                <td className="p-4">
                  {user.isActive
                    ? user.activationStatus === 'pending'
                      ? 'Menunggu aktivasi'
                      : 'Aktif'
                    : 'Nonaktif'}
                </td>
                <td className="flex flex-wrap gap-3 p-4">
                  <button
                    type="button"
                    className="text-blue-300"
                    onClick={() => setEditingUser(user)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-amber-300"
                    onClick={() => void handlePasswordReset(user)}
                  >
                    Reset / kode aktivasi
                  </button>
                </td>
              </tr>
            ))}
            {!users.length && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-gray-400">
                  Belum ada pengguna pada organisasi ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editingUser !== undefined && (
        <UserForm
          user={editingUser}
          branches={branches}
          isSaving={isCreating}
          onCancel={() => setEditingUser(undefined)}
          onSubmit={(value) => void handleSave(value)}
        />
      )}
    </div>
  )
}

const permissionOptions = [
  ['relay:control', 'Kontrol relay'],
  ['table:transfer', 'Transfer meja'],
  ['transaction:resolve', 'Selesaikan pembayaran'],
  ['users:manage', 'Kelola pengguna'],
  ['devices:manage', 'Kelola perangkat'],
  ['pricing:manage', 'Kelola harga'],
  ['reports:read', 'Lihat laporan'],
] as const

function UserForm({
  user,
  branches,
  isSaving,
  onCancel,
  onSubmit,
}: {
  user: User | null
  branches: Branch[]
  isSaving: boolean
  onCancel: () => void
  onSubmit: (value: UserMutationRequest) => void
}) {
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<'admin' | 'employee'>(user?.role ?? 'employee')
  const [isActive, setIsActive] = useState(user?.isActive ?? true)
  const [branchIds, setBranchIds] = useState(
    user?.grants.filter((grant) => grant.active).map((grant) => grant.branchId) ?? []
  )
  const initialPermissions = user?.grants
    .filter((grant) => grant.active)
    .flatMap((grant) => grant.permissions) ?? ['relay:control', 'table:transfer', 'transaction:resolve']
  const [permissions, setPermissions] = useState(Array.from(new Set(initialPermissions)))

  const toggleValue = (
    value: string,
    current: string[],
    setter: (next: string[]) => void
  ) => {
    setter(
      current.includes(value)
        ? current.filter((entry) => entry !== value)
        : [...current, value]
    )
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!branchIds.length) return
    onSubmit({ name, email, role, isActive, branchIds, permissions })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-lg bg-gray-900 p-6 text-gray-100"
      >
        <h2 className="text-2xl font-bold">{user ? 'Edit pengguna' : 'Tambah pengguna'}</h2>
        <label className="block">
          Nama
          <input
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded bg-gray-700 p-2"
          />
        </label>
        <label className="block">
          Email
          <input
            required
            type="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded bg-gray-700 p-2"
          />
        </label>
        <label className="block">
          Role
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as 'admin' | 'employee')}
            className="mt-1 w-full rounded bg-gray-700 p-2"
          >
            <option value="employee">Karyawan</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <fieldset className="space-y-2">
          <legend className="font-semibold">Akses cabang</legend>
          {branches.map((branch) => (
            <label key={branch.id} className="mr-4 inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={branchIds.includes(branch.id)}
                onChange={() => toggleValue(branch.id, branchIds, setBranchIds)}
              />
              {branch.code} — {branch.name}
            </label>
          ))}
          {!branches.length && <p className="text-amber-300">Belum ada cabang terdaftar.</p>}
        </fieldset>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="font-semibold">Permissions</legend>
          {permissionOptions.map(([permission, label]) => (
            <label key={permission} className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={permissions.includes(permission)}
                onChange={() => toggleValue(permission, permissions, setPermissions)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {user && (
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            Akun aktif
          </label>
        )}
        {role === 'admin' && !permissions.includes('users:manage') && (
          <p className="text-amber-300">Role admin memerlukan permission Kelola pengguna.</p>
        )}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="rounded border px-4 py-2">
            Batal
          </button>
          <Button type="submit" disabled={isSaving || !branchIds.length}>
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      </form>
    </div>
  )
}

export default Users
