'use client'

import { useRouter } from 'next/navigation'
import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import { useForm } from '@/hooks/useForm'
import { useLoginMutation } from '@/lib/redux/api/auth'
import { errorMessage } from '@/utils/errorMessage'
import { SignInFormValues } from './inteface'
import { validateSignIn } from './validation'

const SignIn = () => {
  const router = useRouter()
  const { showErrorAlert } = useAppDispatch()
  const [login, { isError, error }] = useLoginMutation()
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
      await login({
        email: values.email,
        password: values.password,
        expectedRole: 'admin',
      }).unwrap()

      resetForm()
      router.push('/admin/finance')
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
      </div>
    </div>
  )
}

export default SignIn
