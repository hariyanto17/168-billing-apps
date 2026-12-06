import Layout from '@/components/layout'
import React from 'react'

const navItems = [
  { name: 'Home', href: '/employee/home' },
  { name: 'Keuangan', href: '/employee/finance' },
  { name: 'Penjualan Produk', href: '/employee/products' },
  { name: 'Reservasi', href: '/employee/reservation' },
  { name: 'Open Bill', href: '/employee/open-bills' },
  { name: 'Profile', href: '/employee/profile' },
]

const EmployeeLayout = ({ children }: { children: React.ReactNode }) => {
  return <Layout navItems={navItems}>{children}</Layout>
}

export default EmployeeLayout
