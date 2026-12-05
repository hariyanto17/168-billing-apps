'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  useChangePasswordMutation,
  useMeQuery,
} from '@/lib/redux/api/auth'
import { FormEvent, useState } from 'react'

const ProfileComponents = () => {
  const { data, isLoading } = useMeQuery()
  const [changePassword, { isLoading: isChanging }] =
    useChangePasswordMutation()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const authorization = data?.authorization
  const user = data?.user

  const submitPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (newPassword.length < 12 || newPassword.length > 128) {
      showErrorAlert('Password baru harus terdiri dari 12 sampai 128 karakter.')
      return
    }
    if (newPassword !== confirmation) {
      showErrorAlert('Konfirmasi password tidak sama.')
      return
    }
    if (newPassword === currentPassword) {
      showErrorAlert('Password baru harus berbeda dari password lama.')
      return
    }
    try {
      await changePassword({ currentPassword, newPassword }).unwrap()
      setCurrentPassword('')
      setNewPassword('')
      setConfirmation('')
      showSuccessAlert('Password Local berhasil diubah.')
    } catch {
      showErrorAlert('Password tidak dapat diubah. Pastikan password saat ini benar.')
    }
  }

  if (isLoading || !user) {
    return <p className="p-8 text-center text-gray-300">Memuat profil...</p>
  }

  return (
    <div className="container mx-auto max-w-3xl space-y-8 py-8">
      <h1 className="text-gradient text-center text-4xl font-bold">
        Profil Pengguna
      </h1>
      <section className="space-y-4 rounded-lg bg-gray-800 p-6 text-gray-100">
        <h2 className="text-2xl font-semibold">{user.name}</h2>
        <p>{user.email}</p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-gray-400">Role</dt>
            <dd className="capitalize">{user.role}</dd>
          </div>
          <div>
            <dt className="text-gray-400">Status akun</dt>
            <dd>{user.isActive ? 'Aktif' : 'Dinonaktifkan di Cloud'}</dd>
          </div>
          <div>
            <dt className="text-gray-400">Instalasi</dt>
            <dd>{user.installationId}</dd>
          </div>
          <div>
            <dt className="text-gray-400">Status otorisasi offline</dt>
            <dd className={authorization?.authorizationValid ? 'text-green-400' : 'text-amber-300'}>
              {authorization?.authorizationValid ? 'Berlaku' : 'Kedaluwarsa'}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-gray-400">Lease berakhir (waktu backend)</dt>
            <dd>
              {authorization?.offlineLeaseExpiresAt
                ? new Date(authorization.offlineLeaseExpiresAt).toLocaleString('id-ID')
                : 'Belum pernah tersinkronisasi'}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-gray-400">Terakhir diotorisasi Cloud</dt>
            <dd>
              {authorization?.lastCloudAuthorizedAt
                ? new Date(authorization.lastCloudAuthorizedAt).toLocaleString('id-ID')
                : 'Belum pernah tersinkronisasi'}
            </dd>
          </div>
        </dl>
        {authorization?.clockRollbackDetected && (
          <p role="alert" className="text-red-300">
            Perubahan jam backend terdeteksi. Login baru dan kontrol baru diblokir
            sampai sinkronisasi Cloud berhasil.
          </p>
        )}
      </section>

      <form
        onSubmit={submitPasswordChange}
        className="space-y-2 rounded-2xl border border-gray-700/60 bg-gray-800 p-6 text-gray-100 shadow-2xl"
      >
        <h2 className="text-xl font-semibold">Ubah Password</h2>
        <p className="mb-5 text-sm text-gray-300">
          Pegawai dapat mengganti password akunnya sendiri. Perubahan disimpan
          di Local dan tetap berlaku saat aplikasi offline.
        </p>
        <Input
          id="local-current-password"
          label="Password lama"
          required
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <Input
          id="local-new-password"
          label="Password baru"
          required
          minLength={12}
          maxLength={128}
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          description="Minimal 12 karakter dan maksimal 128 karakter."
        />
        <Input
          id="local-confirm-password"
          label="Konfirmasi password baru"
          required
          minLength={12}
          maxLength={128}
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        <Button type="submit" disabled={isChanging}>
          {isChanging ? 'Menyimpan...' : 'Ubah password'}
        </Button>
      </form>
    </div>
  )
}

export default ProfileComponents
