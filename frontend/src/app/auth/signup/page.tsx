'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { firebaseAuth, firestoreDb } from '@/config/firebase'
import { useForm } from '@/hooks/useForm'
import { errorMessage } from '@/utils/errorMessage'
import { createUserWithEmailAndPassword } from 'firebase/auth'
import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SignUpFormValues } from './interface'
import { validateSignup } from './validation'

const Signup = () => {
  const router = useRouter()

  const {
    formData,
    errors,
    isSubmitting,
    handleChange,
    handleSubmit,
    setErrors,
    resetForm,
  } = useForm<SignUpFormValues>(
    {
      name: '',
      email: '',
      password: '',
      inviteCode: '',
    },
    validateSignup
  )

  const onSubmit = async (values: SignUpFormValues) => {
    try {
      // create auth user
      const userCredential = await createUserWithEmailAndPassword(
        firebaseAuth,
        values.email,
        values.password
      )
      const user = userCredential.user

      // save user data to Firestore
      await setDoc(doc(firestoreDb, 'users', user.uid), {
        name: values.name,
        email: values.email,
        role: 'employee',
        isActive: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      resetForm()
      router.push('/auth/signin')
    } catch (error: unknown) {
      const message = errorMessage(error)
      setErrors((prev) => ({
        ...prev,
        form: message,
      }))
    }
  }

  return (
    <div className="">
      <div className="bg-secondary-dark w-full max-w-md rounded-xl p-8 shadow-lg">
        <div className="pb-6 text-center">
          <h1 className="text-accent-silver mb-2 text-3xl font-bold">
            Sign Up
          </h1>
          <p className="text-sm font-normal text-gray-400">
            selamat datang di rental PS terbaik di bone
          </p>
        </div>
        <form
          className="mb-5 flex flex-col gap-5"
          onSubmit={handleSubmit(onSubmit)}
        >
          <Input
            label="Nama"
            value={formData.name}
            name="name"
            onChange={handleChange}
            error={errors.name}
          />
          <Input
            label="Email"
            value={formData.email}
            name="email"
            onChange={handleChange}
            error={errors.email}
          />
          <Input
            label="Password"
            type="password"
            value={formData.password}
            name="password"
            onChange={handleChange}
            error={errors.password}
          />
          <Button type="submit">{isSubmitting ? 'Mendaftar' : 'Daftar'}</Button>
        </form>
        <div className="mt-2 flex justify-center gap-1 text-gray-200">
          <p className="text-white">saya mau</p>
          <Link
            className="text-primary-cta hover:text-primary-cta/80 font-semibold"
            href={'/auth/signin'}
          >
            Masuk
          </Link>
        </div>
      </div>
    </div>
  )
}

export default Signup
