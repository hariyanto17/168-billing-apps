'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import {
  useActivateMutation,
  useEnrollDeviceMutation,
} from '@/lib/redux/api/auth'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'

const Signup = () => {
  const router = useRouter()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [enrollDevice, { isLoading: isEnrolling }] = useEnrollDeviceMutation()
  const [activate, { isLoading: isActivating }] = useActivateMutation()
  const [deviceEnrollmentCode, setDeviceEnrollmentCode] = useState('')
  const [activationToken, setActivationToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const isSubmitting = isEnrolling || isActivating

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    if (password.length < 12 || password.length > 128) {
      setErrorMessage('Password harus terdiri dari 12 sampai 128 karakter.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak sama.')
      return
    }

    try {
      const deviceRequestId =
        sessionStorage.getItem('local-device-enrollment-request-id') ||
        crypto.randomUUID()
      sessionStorage.setItem(
        'local-device-enrollment-request-id',
        deviceRequestId
      )
      await enrollDevice({
        enrollmentCode: deviceEnrollmentCode.trim(),
        label: 'Local cashier backend',
        requestId: deviceRequestId,
      }).unwrap()

      const activationRequestId =
        sessionStorage.getItem('local-user-activation-request-id') ||
        crypto.randomUUID()
      sessionStorage.setItem(
        'local-user-activation-request-id',
        activationRequestId
      )
      await activate({
        activationToken: activationToken.trim(),
        password,
        requestId: activationRequestId,
      }).unwrap()

      sessionStorage.removeItem('local-user-activation-request-id')
      setPassword('')
      setConfirmPassword('')
      showSuccessAlert(
        'Akun berhasil diaktifkan. Silakan masuk dengan password baru.'
      )
      router.push('/auth/signin')
    } catch {
      const message =
        'Aktivasi gagal. Periksa kode, koneksi Cloud, dan pastikan kode belum kedaluwarsa atau digunakan.'
      setErrorMessage(message)
      showErrorAlert(message)
    }
  }

  return (
    <div className="bg-secondary-dark/90 w-full max-w-md rounded-2xl border border-cyan-800/40 p-6 shadow-2xl shadow-cyan-950/30 sm:p-8">
      <div className="pb-6 text-center">
        <h1 className="text-accent-silver mb-2 text-3xl font-bold">
          Aktivasi Kasir
        </h1>
        <p className="text-sm text-gray-400">
          Perangkat dan akun harus didaftarkan administrator Cloud.
        </p>
      </div>
      <form className="flex flex-col gap-5" onSubmit={onSubmit}>
        <Input
          label="Kode enrollment perangkat"
          value={deviceEnrollmentCode}
          name="deviceEnrollmentCode"
          onChange={(event) => setDeviceEnrollmentCode(event.target.value)}
          id="device-enrollment-code"
        />
        <Input
          label="Kode aktivasi akun"
          value={activationToken}
          name="activationToken"
          onChange={(event) => setActivationToken(event.target.value)}
          id="activation-token"
        />
        <Input
          label="Password baru"
          type="password"
          value={password}
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          id="activation-password"
        />
        <Input
          label="Konfirmasi password"
          type="password"
          value={confirmPassword}
          name="confirmPassword"
          onChange={(event) => setConfirmPassword(event.target.value)}
          id="activation-password-confirm"
        />
        {errorMessage && (
          <p role="alert" className="text-sm text-red-400">
            {errorMessage}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Memproses...' : 'Aktifkan akun'}
        </Button>
      </form>
      <button
        type="button"
        className="mt-5 w-full text-sm text-gray-300 underline"
        onClick={() => router.push('/auth/signin')}
      >
        Kembali ke login
      </button>
    </div>
  )
}

export default Signup
