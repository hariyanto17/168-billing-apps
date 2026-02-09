'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useForm } from '@/hooks/useForm'
import { errorMessage } from '@/utils/errorMessage'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SignInFormValues } from './inteface'
import { validateSignIn } from './validation'
import { useDispatch } from 'react-redux'
import { setUser } from '@/lib/redux/slice/userSlice'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import useReservations from '@/hooks/useReservations'
import { useLoginMutation } from '@/lib/redux/api/auth'

const SignIn = () => {
  const router = useRouter()
  const dispatch = useDispatch()
  const { showErrorAlert } = useAppDispatch()
  const { fetchReservations } = useReservations()
  const [login] = useLoginMutation()

  const {
    formData,
    errors,
    isSubmitting,
    handleChange,
    handleSubmit,
    setErrors,
    resetForm,
  } = useForm<SignInFormValues>(
    {
      email: '',
      password: '',
    },
    validateSignIn
  )

  const onSubmit = async (values: SignInFormValues) => {
    try {
      // Login via VIP-1 PostgreSQL API
      const userData = await login({
        email: values.email,
        password: values.password,
      }).unwrap()

      // Check if user is active
      if (userData.isActive === false) {
        showErrorAlert(
          'Akun dinonaktifkan',
          'Silahkan hubungi administrator untuk informasi lebih lanjut.'
        )
        return
      }

      // Set user in Redux store
      dispatch(
        setUser({
          uid: userData.uid,
          name: userData.name,
          email: userData.email,
          role: userData.role as 'admin' | 'employee',
        })
      )

      resetForm()
      fetchReservations()

      // Redirect based on role
      if (userData.role === 'employee') {
        router.push('/employee/home')
      } else if (userData.role === 'admin') {
        router.push('/admin/finance')
      }
    } catch (error: any) {
      const message = errorMessage(error)
      showErrorAlert(message)
      setErrors((prev) => ({
        ...prev,
        form: message,
      }))
    }
  }

  return (
    <div className="">
      <div className="bg-secondary-dark rounded-xl p-8 shadow-lg">
        <div className="pb-6 text-center">
          <h1 className="text-accent-silver mb-2 text-3xl font-bold">
            Sign In
          </h1>
          <p className="text-sm font-normal text-gray-400">
            Selamat datang kembali
          </p>
        </div>
        <form
          className="mb-5 flex flex-col gap-5"
          onSubmit={handleSubmit(onSubmit)}
        >
          <Input
            label="Email"
            value={formData.email}
            name="email"
            onChange={handleChange}
            error={errors.email}
            id="email-input"
          />
          <Input
            label="Password"
            type="password"
            value={formData.password}
            name="password"
            onChange={handleChange}
            error={errors.password}
            id="password-input"
          />
          <Button type="submit">{isSubmitting ? 'Loading...' : 'Masuk'}</Button>
        </form>
        <div className="mt-2 flex justify-center gap-1 text-gray-200">
          <p className="text-gray-300">Saya mau</p>
          <Link
            className="text-primary-cta hover:text-primary-cta/80 font-semibold transition duration-200"
            href={'/auth/signup'}
          >
            Daftar
          </Link>
        </div>
      </div>
    </div>
  )
}

export default SignIn
