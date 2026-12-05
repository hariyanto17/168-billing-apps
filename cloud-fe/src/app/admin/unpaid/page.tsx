import { redirect } from 'next/navigation'

const UnpaidCompatibilityRoute = () => {
  redirect('/admin/open-bills')
}

export default UnpaidCompatibilityRoute
