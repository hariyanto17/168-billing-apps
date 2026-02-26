import Layout from '@/components/layout'
import React from 'react'

const navItems = [
  { name: 'Home', href: '/employee/home' },
  { name: 'Keuangan', href: '/employee/finance' },
  { name: 'Reservasi', href: '/employee/reservation' },
  { name: 'Belum Bayar', href: '/employee/unpaid' },
  { name: 'Kontrak karyawan', href: '/employee/contract' },
  { name: 'Profile', href: '/employee/profile' },
]

const EmployeeLayout = ({ children }: { children: React.ReactNode }) => {
  return <Layout navItems={navItems}>{children}</Layout>
}

export default EmployeeLayout
