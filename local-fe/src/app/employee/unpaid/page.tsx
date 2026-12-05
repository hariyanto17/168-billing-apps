import { redirect } from 'next/navigation'

const UnpaidCompatibilityRoute = () => {
  redirect('/employee/open-bills')
}

export default UnpaidCompatibilityRoute
