'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useActivateMutation } from '@/lib/redux/api/auth'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'

const Signup = () => {
  const router = useRouter()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const [activate, { isLoading: isActivating }] = useActivateMutation()
  const [activationToken, setActivationToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const onResetPassword = async (event: FormEvent<HTMLFormElement>) => {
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
      const message =
        'Reset password gagal. Periksa kode reset dan pastikan kode belum kedaluwarsa atau digunakan.'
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

      <form className="flex flex-col gap-5" onSubmit={onResetPassword}>
        <h2 className="text-xl font-semibold text-white">Reset password</h2>
        <p className="text-sm text-gray-400">
          Gunakan kode reset yang diterbitkan administrator Cloud. Pegawai baru
          tidak perlu aktivasi akun.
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
          minLength={12}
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
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          required
        />
        <Button type="submit" disabled={isActivating}>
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
