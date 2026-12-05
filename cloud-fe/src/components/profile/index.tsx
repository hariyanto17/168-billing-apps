'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  useChangePasswordMutation,
  useLogoutMutation,
  useMeQuery,
} from '@/lib/redux/api/auth'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'

const ProfileComponents = () => {
  const router = useRouter()
  const { data, isLoading } = useMeQuery()
  const [changePassword, { isLoading: isChanging }] =
    useChangePasswordMutation()
  const [logout] = useLogoutMutation()
  const { showErrorAlert, showSuccessAlert, clearcurrentUserData } =
    useAppDispatch()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmationPassword, setConfirmationPassword] = useState('')

  const submitPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (currentPassword.length === 0) {
      showErrorAlert('Password lama wajib diisi.')
      return
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      showErrorAlert('Password baru harus terdiri dari 12 sampai 128 karakter.')
      return
    }
    if (newPassword !== confirmationPassword) {
      showErrorAlert('Konfirmasi password baru tidak sama.')
      return
    }
    if (newPassword === currentPassword) {
      showErrorAlert('Password baru harus berbeda dari password lama.')
      return
    }
    try {
      await changePassword({
        currentPassword,
        newPassword,
        confirmationPassword,
      }).unwrap()
      setCurrentPassword('')
      setNewPassword('')
      setConfirmationPassword('')
      clearcurrentUserData()
      showSuccessAlert(
        'Password berhasil diubah',
        'Silakan login kembali dengan password baru.'
      )
      await logout().unwrap()
      router.replace('/auth/signin')
    } catch {
      showErrorAlert(
        'Password tidak dapat diubah',
        'Periksa password lama dan coba kembali.'
      )
    }
  }

  if (isLoading) {
    return <p className="p-8 text-center text-gray-300">Memuat profil...</p>
  }

  const currentUser = data?.user
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg bg-gray-800 p-8 text-center text-gray-300 shadow-xl">
        <h1 className="text-gradient mb-4 text-4xl font-bold">
          Profil Pengguna
        </h1>
        <p>Data profil tidak tersedia. Silakan login kembali.</p>
      </div>
    )
  }

  return (
    <main className="container mx-auto max-w-5xl space-y-6 px-4 py-8">
      <h1 className="text-gradient text-center text-4xl font-bold">
        Profil Pengguna
      </h1>

      <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-2xl border border-gray-700/60 bg-gray-800/95 p-6 shadow-2xl">
          <div className="mb-6 flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-blue-700 text-2xl font-bold text-white shadow-lg">
              {currentUser.name.trim().charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">
                {currentUser.name}
              </h2>
              <p className="text-gray-300">{currentUser.email}</p>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-4 text-gray-300 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-700 bg-gray-900/40 p-4">
              <dt className="text-sm text-gray-400">Role</dt>
              <dd className="mt-1 font-semibold capitalize">
                {currentUser.role}
              </dd>
            </div>
            <div className="rounded-xl border border-gray-700 bg-gray-900/40 p-4">
              <dt className="text-sm text-gray-400">Status</dt>
              <dd
                className={`mt-1 font-semibold ${
                  currentUser.isActive ? 'text-green-400' : 'text-red-400'
                }`}
              >
                {currentUser.isActive ? 'Aktif' : 'Nonaktif'}
              </dd>
            </div>
          </dl>
        </div>

        <form
          onSubmit={submitPasswordChange}
          className="rounded-2xl border border-gray-700/60 bg-gray-800/95 p-6 shadow-2xl"
        >
          <div className="mb-6">
            <h2 className="text-xl font-bold text-white">Ubah Password</h2>
            <p className="mt-1 text-sm text-gray-400">
              Password lama dan password baru diperlukan untuk memperbarui akun.
            </p>
          </div>

          <Input
            id="cloud-current-password"
            label="Password lama"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            extraContainerClasses="mb-5"
          />
          <Input
            id="cloud-new-password"
            label="Password baru"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            description="Minimal 12 karakter dan maksimal 128 karakter."
            extraContainerClasses="mb-5"
          />
          <Input
            id="cloud-confirm-password"
            label="Konfirmasi password baru"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={confirmationPassword}
            onChange={(event) =>
              setConfirmationPassword(event.target.value)
            }
            extraContainerClasses="mb-5"
          />
          <Button type="submit" disabled={isChanging}>
            {isChanging ? 'Menyimpan...' : 'Ubah Password'}
          </Button>
        </form>
      </section>
    </main>
  )
}

export default ProfileComponents
