'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import { useForm } from '@/hooks/useForm'
import { useLoginMutation, useRegisterMutation } from '@/lib/redux/api/auth'
import { errorMessage } from '@/utils/errorMessage'
import { SignInFormValues } from './inteface'
import { validateSignIn } from './validation'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { firebaseAuth, firestoreDb } from '@/config/firebase'
import { doc, getDoc } from 'firebase/firestore'

const SignIn = () => {
  const router = useRouter()
  const { showErrorAlert } = useAppDispatch()
  const [login, { isError, error }] = useLoginMutation()
  const [register] = useRegisterMutation()
  useErrorHandler(isError, error)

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
      // Step 1: Sign in with Firebase for authentication
      const userCredential = await signInWithEmailAndPassword(
        firebaseAuth,
        values.email,
        values.password
      )
      const firebaseUser = userCredential.user

      // Step 2: Get user name from Firestore (if exists) or use Firebase displayName
      let userName = firebaseUser.displayName || values.email.split('@')[0]

      try {
        const userDocRef = doc(firestoreDb, 'users', firebaseUser.uid)
        const userDocSnap = await getDoc(userDocRef)
        console.log('userDocSnap', userDocSnap)

        if (userDocSnap.exists()) {
          const firestoreData = userDocSnap.data()
          console.log('userDocSnap', firestoreData)
          userName = firestoreData.name || userName
        }
      } catch (firestoreError) {
        // Ignore Firestore errors, use fallback name
        console.log('Firestore check skipped:', firestoreError)
      }

      // Step 3: Try to login to Postgre backend
      let loginResponse
      try {
        loginResponse = await login({
          email: values.email,
          password: values.password,
        }).unwrap()
      } catch (loginError: any) {
        // Step 4: If backend login fails, try to register the user
        try {
          await register({
            name: userName,
            email: values.email,
            password: values.password,
            role: 'admin', // Default role, adjust as needed
          }).unwrap()

          // Registration successful, try login again
          loginResponse = await login({
            email: values.email,
            password: values.password,
          }).unwrap()
        } catch (registerError: any) {
          const message = errorMessage(registerError)
          showErrorAlert(message)
          setErrors((prev) => ({
            ...prev,
            form: message,
          }))
          return
        }
      }

      const userData = loginResponse.data.user

      resetForm()
      if (userData.role === 'admin') {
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
