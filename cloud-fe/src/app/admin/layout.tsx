'use client'

import Layout from '@/components/layout'
import { RootState } from '@/lib/redux/store'
import { redirect } from 'next/navigation'
import React from 'react'
import { useSelector } from 'react-redux'

const navItems = [
  { name: 'Keuangan', href: '/admin/finance' },
  { name: 'User Management', href: '/admin/users' },
  { name: 'Harga', href: '/admin/pricingTier' },
  { name: 'analisis', href: '/admin/analysis' },
  { name: 'Promo', href: '/admin/promo' },
  { name: 'Open Bill', href: '/admin/open-bills' },
  { name: 'Kategori Produk', href: '/admin/product-category' },
  { name: 'Produk', href: '/admin/product' },
  { name: 'Profile', href: '/admin/profile' },
]

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  const { currentUser } = useSelector((state: RootState) => state.user)

  if (currentUser?.role === 'employee') {
    redirect('/auth/signin')
  }

  return <Layout navItems={navItems}>{children}</Layout>
}

export default AdminLayout
