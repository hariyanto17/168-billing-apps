'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useForm } from '@/hooks/useForm'
import { errorMessage } from '@/utils/errorMessage'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SignInFormValues } from './inteface'
import { validateSignIn } from './validation'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { firebaseAuth, firestoreDb } from '@/config/firebase'
import { useDispatch } from 'react-redux'
import { setUser } from '@/lib/redux/slice/userSlice'
import { doc, getDoc } from 'firebase/firestore'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import useReservations from '@/hooks/useReservations'
import employeeAuthService from '@/services/employeeAuth'

const SignIn = () => {
  const router = useRouter()
  const dispatch = useDispatch()
  const { showErrorAlert } = useAppDispatch()
  const { fetchReservations } = useReservations()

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
      // Try employee login first (PostgreSQL)
      try {
        const employeeUser = await employeeAuthService.loginEmployee(
          values.email,
          values.password
        )
        dispatch(
          setUser({
            uid: employeeUser.uid,
            name: employeeUser.name,
            email: employeeUser.email,
            role: employeeUser.role as 'admin' | 'employee',
          })
        )
        resetForm()
        fetchReservations()
        router.push('/employee/home')
        return
      } catch (employeeError: any) {
        // If user not found in PostgreSQL, try admin login (Firestore)
        if (
          employeeError.message?.includes('not found') ||
          employeeError.response?.status === 404
        ) {
          console.log('[SignIn] User not in PostgreSQL, trying Firestore...')
        } else {
          // Other errors (not activated, wrong password) should be re-thrown
          throw employeeError
        }
      }

      // Try admin login (Firestore)
      const userCredential = await signInWithEmailAndPassword(
        firebaseAuth,
        values.email,
        values.password
      )
      const user = userCredential.user

      const userDocRef = doc(firestoreDb, 'users', user.uid)
      const userDocSnap = await getDoc(userDocRef)

      if (userDocSnap.exists()) {
        const userData = userDocSnap.data()
        dispatch(
          setUser({
            uid: user.uid,
            name: userData.name,
            email: userData.email,
            role: userData.role,
          })
        )
        resetForm()
        if (userData.isActive === false) {
          showErrorAlert(
            'Akun dinonaktifkan',
            'Silahkan hubungi administrator untuk informasi lebih lanjut.'
          )
          return
        }
        fetchReservations()
        if (userData.role === 'employee') router.push('/employee/home')
        if (userData.role === 'admin') router.push('/admin/finance')
      } else {
        throw new Error('User data not found')
      }
    } catch (error: unknown) {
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
