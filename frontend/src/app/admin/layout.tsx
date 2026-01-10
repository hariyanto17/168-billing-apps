'use client'

import Layout from '@/components/layout'
import React from 'react'

const navItems = [
  { name: 'Keuangan', href: '/admin/finance' },
  { name: 'User Management', href: '/admin/users' },
  { name: 'Product Management', href: '/admin/table' },
  { name: 'analisis', href: '/admin/analysis' },
  { name: 'Promo', href: '/admin/promo' },
  { name: 'Belum Bayar', href: '/admin/unpaid' },
  { name: 'Reservation', href: '/admin/reservation' },
  { name: 'Kontrak karyawan', href: '/admin/contract' },
  { name: 'Profile', href: '/admin/profile' },
]

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  return <Layout navItems={navItems}>{children}</Layout>
}

export default AdminLayout
