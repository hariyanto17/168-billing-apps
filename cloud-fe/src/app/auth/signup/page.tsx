import Link from 'next/link'

const Signup = () => (
  <div className="bg-secondary-dark rounded-xl p-8 text-center shadow-lg">
    <h1 className="text-accent-silver mb-2 text-2xl font-bold">
      Pendaftaran admin dinonaktifkan
    </h1>
    <p className="mb-5 text-sm text-gray-300">
      Hubungi administrator untuk membuat atau mengaktifkan akun.
    </p>
    <Link
      className="text-primary-cta hover:text-primary-cta/80 font-semibold"
      href="/auth/signin"
    >
      Kembali ke login
    </Link>
  </div>
)

export default Signup
