import Link from 'next/link'

const Signup = () => (
  <div className="rounded-2xl border border-cyan-800/40 bg-secondary-dark/90 p-6 text-center shadow-2xl shadow-cyan-950/30 sm:p-8">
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
