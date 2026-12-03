import { SignUpFormValues } from './interface'

export const validateSignup = (values: SignUpFormValues) => {
  const errors: Partial<SignUpFormValues> = {}

  if (values.name.trim().length < 2 || values.name.trim().length > 120) {
    errors.name = 'Nama harus terdiri dari 2 sampai 120 karakter.'
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) || values.email.length > 254) {
    errors.email = 'Format email tidak valid.'
  }

  if (values.password.length < 12 || values.password.length > 128) {
    errors.password = 'Password harus terdiri dari 12 sampai 128 karakter.'
  }

  return errors
}
