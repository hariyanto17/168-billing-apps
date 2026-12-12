'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  useActivateMutation,
  useEnrollDeviceMutation,
  useInstallationStatusQuery,
} from '@/lib/redux/api/auth'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'

const Signup = () => {
  const router = useRouter()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [activate, { isLoading: isActivating }] = useActivateMutation()
  const [enrollDevice, { isLoading: isEnrolling }] = useEnrollDeviceMutation()
  const {
    data: installationStatus,
    isLoading: isInstallationStatusLoading,
    refetch: refetchInstallationStatus,
  } = useInstallationStatusQuery()
  const [activationToken, setActivationToken] = useState('')
  const [enrollmentCode, setEnrollmentCode] = useState('')
  const [showDeviceEnrollment, setShowDeviceEnrollment] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const onResetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    if (isInstallationStatusLoading || installationStatus?.enrolled !== true) {
      setErrorMessage(
        installationStatus?.automaticProvisioningEnabled
          ? 'Perangkat Local sedang disiapkan otomatis. Pastikan Cloud dapat diakses, lalu coba lagi.'
          : 'Daftarkan perangkat Local dengan kode Cloud sebelum mengatur password.'
      )
      return
    }
    if (password.length < 6 || password.length > 128) {
      setErrorMessage('Password harus terdiri dari 6 sampai 128 karakter.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak sama.')
      return
    }

    try {
      const requestId =
        sessionStorage.getItem('local-user-activation-request-id') ||
        crypto.randomUUID()
      sessionStorage.setItem('local-user-activation-request-id', requestId)
      await activate({
        activationToken: activationToken.trim(),
        password,
        requestId,
      }).unwrap()
      sessionStorage.removeItem('local-user-activation-request-id')
      setPassword('')
      setConfirmPassword('')
      showSuccessAlert('Password berhasil diatur. Silakan masuk.')
      router.push('/auth/signin')
    } catch {
      const message = installationStatus?.enrolled === true
        ? 'Reset password gagal. Periksa kode reset dan pastikan kode belum kedaluwarsa atau digunakan.'
        : 'Perangkat Local belum terdaftar. Daftarkan perangkat sebelum mengatur password.'
      setErrorMessage(message)
      showErrorAlert(message)
    }
  }

  const onEnrollDevice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    try {
      await enrollDevice({
        enrollmentCode: enrollmentCode.trim(),
        force: installationStatus?.enrolled === true,
      }).unwrap()
      await refetchInstallationStatus()
      setEnrollmentCode('')
      setShowDeviceEnrollment(false)
      showSuccessAlert('Perangkat Local berhasil didaftarkan ke Cloud.')
    } catch {
      const message =
        'Enrollment perangkat gagal. Periksa kode dari administrator Cloud dan pastikan belum kedaluwarsa atau digunakan.'
      setErrorMessage(message)
      showErrorAlert(message)
    }
  }

  return (
    <div className="bg-secondary-dark/90 w-full max-w-md space-y-8 rounded-2xl border border-cyan-800/40 p-6 shadow-2xl shadow-cyan-950/30 sm:p-8">
      <header className="text-center">
        <h1 className="text-accent-silver mb-2 text-3xl font-bold">
          Atur Password Local
        </h1>
        <p className="text-sm text-gray-400">
          Akun pegawai dibuat dan diaktifkan oleh administrator Cloud.
        </p>
      </header>

      {installationStatus?.automaticProvisioningEnabled &&
        installationStatus.enrolled !== true && (
          <p className="rounded-lg border border-cyan-700/60 bg-cyan-950/30 p-3 text-sm text-cyan-100">
            Perangkat Local didaftarkan otomatis saat Cloud tersedia.
          </p>
        )}

      {!installationStatus?.automaticProvisioningEnabled &&
        installationStatus?.enrolled === true && (
        <button
          type="button"
          className="w-full text-sm text-gray-300 underline"
          onClick={() => setShowDeviceEnrollment((visible) => !visible)}
        >
          Daftarkan ulang perangkat Local
        </button>
        )}

      {!isInstallationStatusLoading &&
        !installationStatus?.automaticProvisioningEnabled &&
        installationStatus?.enrolled !== true && (
        <p className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 text-sm text-amber-100">
          Perangkat ini belum terdaftar. Minta administrator Cloud menerbitkan
          kode enrollment sebelum mengatur password pegawai.
        </p>
        )}

      {!installationStatus?.automaticProvisioningEnabled &&
        (installationStatus?.enrolled !== true || showDeviceEnrollment) && (
          <form className="flex flex-col gap-3" onSubmit={onEnrollDevice}>
            <Input
              label="Kode enrollment perangkat"
              value={enrollmentCode}
              name="enrollmentCode"
              onChange={(event) => setEnrollmentCode(event.target.value)}
              id="device-enrollment-code"
              required
            />
            {installationStatus?.enrolled === true && (
              <p className="text-xs text-amber-200">
                Enrollment ulang akan mencabut akses perangkat yang terdaftar saat ini.
              </p>
            )}
            <Button type="submit" disabled={isEnrolling || isInstallationStatusLoading}>
              {isEnrolling ? 'Mendaftarkan perangkat...' : 'Daftarkan perangkat'}
            </Button>
          </form>
        )}

      <form className="flex flex-col gap-5" onSubmit={onResetPassword}>
        <h2 className="text-xl font-semibold text-white">Reset password</h2>
        <p className="text-sm text-gray-400">
          Gunakan kode reset yang diterbitkan administrator Cloud. Untuk instalasi
          Local baru, daftarkan perangkat dengan kode enrollment satu kali.
        </p>
        <Input
          label="Kode reset password"
          value={activationToken}
          name="activationToken"
          onChange={(event) => setActivationToken(event.target.value)}
          id="activation-token"
          required
        />
        <Input
          label="Password baru"
          type="password"
          value={password}
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          id="activation-password"
          minLength={6}
          maxLength={128}
          autoComplete="new-password"
          required
        />
        <Input
          label="Konfirmasi password baru"
          type="password"
          value={confirmPassword}
          name="confirmPassword"
          onChange={(event) => setConfirmPassword(event.target.value)}
          id="activation-password-confirm"
          minLength={6}
          maxLength={128}
          autoComplete="new-password"
          required
        />
        <Button
          type="submit"
          disabled={
            isActivating ||
            isEnrolling ||
            isInstallationStatusLoading ||
            installationStatus?.enrolled !== true
          }
        >
          {isActivating ? 'Menyimpan...' : 'Atur password baru'}
        </Button>
      </form>

      {errorMessage && (
        <p role="alert" className="text-sm text-red-400">
          {errorMessage}
        </p>
      )}
      <button
        type="button"
        className="w-full text-sm text-gray-300 underline"
        onClick={() => router.push('/auth/signin')}
      >
        Kembali ke login
      </button>
    </div>
  )
}

export default Signup
