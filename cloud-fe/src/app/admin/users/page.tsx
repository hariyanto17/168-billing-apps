'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  Branch,
  CreateUserRequest,
  User,
  UserMutationRequest,
  useCreateUserMutation,
  useGetAllUsersQuery,
  useGetBranchesQuery,
  useIssueDeviceEnrollmentMutation,
  useResetUserPasswordMutation,
  useUpdateUserMutation,
} from '@/lib/redux/api/usersApi'
import { useEffect, useState } from 'react'

type CredentialNotice = {
  label: string
  value: string
  expiresInMinutes: number
} | null

const Users = () => {
  const [editingUser, setEditingUser] = useState<User | null | undefined>()
  const [notice, setNotice] = useState<CredentialNotice>(null)
  const { data: users = [], isLoading, error: usersError } = useGetAllUsersQuery()
  const { data: branches = [], isLoading: branchesLoading } = useGetBranchesQuery()
  const [createUser, { isLoading: isCreating }] = useCreateUserMutation()
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation()
  const [resetPassword] = useResetUserPasswordMutation()
  const [issueDeviceEnrollment, { isLoading: isIssuingEnrollment }] =
    useIssueDeviceEnrollmentMutation()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()

  const handleSave = async (
    value: UserMutationRequest & { password?: string }
  ) => {
    try {
      if (editingUser) {
        await updateUser({ globalUserId: editingUser.id, user: value }).unwrap()
        showSuccessAlert('Perubahan pengguna disimpan.')
      } else {
        if (!value.password) {
          showErrorAlert('Password awal wajib diisi.')
          return
        }
        const request: CreateUserRequest = {
          ...value,
          password: value.password,
        }
        await createUser(request).unwrap()
        showSuccessAlert('Pengguna dibuat dan langsung aktif.')
      }
      setEditingUser(undefined)
    } catch (error) {
      showErrorAlert('Pengguna tidak dapat disimpan. Periksa data dan coba lagi.')
      console.error('[Users] Save failed:', error)
    }
  }

  const handlePasswordReset = async (user: User) => {
    try {
      const result = await resetPassword({
        globalUserId: user.id,
      }).unwrap()
      setNotice({
        label: `Kode reset password untuk ${user.email}`,
        value: result.activationToken,
        expiresInMinutes: result.activationExpiresInMinutes,
      })
    } catch (error) {
      showErrorAlert('Kode reset tidak dapat diterbitkan.')
      console.error('[Users] Password reset failed:', error)
    }
  }

  const handleDeviceEnrollment = async () => {
    try {
      const result = await issueDeviceEnrollment().unwrap()
      setNotice({
        label: 'Kode enrollment perangkat Local',
        value: result.enrollmentCode,
        expiresInMinutes: result.expiresInMinutes,
      })
    } catch (error) {
      showErrorAlert('Kode enrollment perangkat tidak dapat diterbitkan.')
      console.error('[Users] Device enrollment code issuance failed:', error)
    }
  }

  if (isLoading || branchesLoading) {
    return <p className="p-8 text-center text-gray-200">Memuat pengguna dan cabang...</p>
  }

  return (
    <div className="container mx-auto space-y-8 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-gradient text-4xl font-bold">Manajemen Pengguna</h1>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            disabled={isIssuingEnrollment}
            onClick={() => void handleDeviceEnrollment()}
          >
            {isIssuingEnrollment ? 'Menerbitkan...' : 'Enrollment perangkat Local'}
          </Button>
          <Button type="button" onClick={() => setEditingUser(null)}>
            Tambah pengguna
          </Button>
        </div>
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
            Berlaku {notice.expiresInMinutes} menit. Berikan secara aman; kode
            hanya ditampilkan sekali dan tidak disimpan oleh aplikasi.
          </p>
          <code className="block overflow-x-auto rounded bg-black p-3 text-white">
            {notice.value}
          </code>
        </section>
      )}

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
                <td className="p-4">
                  {user.role === 'admin' ? 'Admin' : 'Karyawan'}
                </td>
                <td className="p-4">{branches[0]?.code ?? 'LOCAL'}</td>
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
                  {user.role === 'employee' && (
                    <button
                      type="button"
                      className="text-amber-300"
                      onClick={() => void handlePasswordReset(user)}
                    >
                      Reset password
                    </button>
                  )}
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
          isSaving={isCreating || isUpdating}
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
  onSubmit: (value: UserMutationRequest & { password?: string }) => void
}) {
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [password, setPassword] = useState('')
  const [confirmationPassword, setConfirmationPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [role, setRole] = useState<User['role']>(user?.role ?? 'employee')
  const [isActive, setIsActive] = useState(user?.isActive ?? true)
  const [branchIds, setBranchIds] = useState(
    user ? branches.map((branch) => branch.id) : []
  )
  const initialPermissions =
    user?.role === 'admin'
      ? []
      : user?.permissions.length
        ? user.permissions
        : ['relay:control', 'table:transfer', 'transaction:resolve']
  const [permissions, setPermissions] = useState(Array.from(new Set(initialPermissions)))

  useEffect(() => {
    if (branches.length) setBranchIds([branches[0].id])
  }, [branches])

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
    if (!user && password !== confirmationPassword) {
      setFormError('Konfirmasi password tidak sama.')
      return
    }
    setFormError('')
    onSubmit({
      name,
      email,
      role,
      isActive,
      branchIds,
      permissions,
      ...(!user ? { password } : {}),
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl border border-cyan-800/40 bg-secondary-dark/95 p-6 text-gray-100 shadow-2xl shadow-cyan-950/30 sm:p-8"
      >
        <header className="text-center">
          <h2 className="text-accent-silver text-2xl font-bold">
            {user ? 'Edit pengguna' : 'Tambah pengguna'}
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Kelola informasi akun dan akses pengguna.
          </p>
        </header>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="Nama"
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            id="user-name"
            autoComplete="name"
            extraContainerClasses="!mb-0"
          />
          <Input
            label="Email"
            required
            type="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            id="user-email"
            autoComplete="email"
            extraContainerClasses="!mb-0"
          />
        </div>
        {!user && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              label="Password awal"
              required
              type="password"
              minLength={6}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              id="user-password"
              extraContainerClasses="!mb-0"
            />
            <Input
              label="Konfirmasi password"
              required
              type="password"
              minLength={6}
              maxLength={128}
              autoComplete="new-password"
              value={confirmationPassword}
              onChange={(event) =>
                setConfirmationPassword(event.target.value)
              }
              id="user-password-confirmation"
              extraContainerClasses="!mb-0"
            />
          </div>
        )}
        {!user ? (
          <label className="relative flex flex-col gap-1">
            <span className="bg-secondary-dark absolute -top-2 left-3 z-10 rounded-md px-1 text-xs text-gray-300">
              Role akun
            </span>
            <select
              value={role}
              onChange={(event) => {
                const nextRole = event.target.value
                if (nextRole !== 'admin' && nextRole !== 'employee') return
                setRole(nextRole)
                setPermissions(
                  nextRole === 'employee'
                    ? ['relay:control', 'table:transfer', 'transaction:resolve']
                    : []
                )
              }}
              className="w-full rounded-lg border border-gray-700 bg-[#2d3748] p-3 text-gray-200 transition-colors focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
            >
              <option value="employee">Karyawan</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        ) : (
          <p className="rounded-lg border border-gray-700/80 bg-gray-900/40 px-4 py-3 text-sm text-gray-300">
            Role akun:{' '}
            <span className="font-semibold text-white">
              {role === 'admin' ? 'Admin' : 'Karyawan'}
            </span>
          </p>
        )}
        {user && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-700/80 bg-gray-900/40 px-4 py-3 text-sm text-gray-200 transition-colors hover:border-cyan-700/80">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-5 w-5 shrink-0 cursor-pointer rounded accent-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
            />
            <span>
              <span className="block font-medium text-white">Akun aktif</span>
              <span className="mt-0.5 block text-xs text-gray-400">
                Pengguna dapat masuk ke aplikasi Local.
              </span>
            </span>
          </label>
        )}
        {role === 'employee' ? (
          <fieldset className="rounded-xl border border-gray-700/80 bg-gray-900/40 p-4">
            <legend className="px-2 font-semibold text-gray-100">
              Izin akses Karyawan
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {permissionOptions.map(([permission, label]) => (
                <label
                  key={permission}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-700/80 bg-gray-800/50 px-3 py-2.5 text-sm text-gray-200 transition-colors hover:border-cyan-700/80 hover:bg-gray-800"
                >
                  <input
                    type="checkbox"
                    checked={permissions.includes(permission)}
                    onChange={() =>
                      toggleValue(permission, permissions, setPermissions)
                    }
                    className="h-5 w-5 shrink-0 cursor-pointer rounded accent-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="rounded-lg border border-cyan-800/40 bg-cyan-950/30 px-4 py-3 text-sm text-cyan-100">
            Akun admin memiliki akses penuh ke Cloud.
          </p>
        )}
        {formError && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm text-red-300"
          >
            {formError}
          </p>
        )}
        <div className="flex flex-col-reverse gap-3 sm:ml-auto sm:w-64 sm:flex-row">
          <Button
            type="button"
            onClick={onCancel}
            extraClasses="flex-1 bg-gray-600 !w-full sm:!w-auto"
          >
            Batal
          </Button>
          <Button
            type="submit"
            disabled={isSaving || !branchIds.length}
            extraClasses="flex-1 !w-full sm:!w-auto"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      </form>
    </div>
  )
}

export default Users
