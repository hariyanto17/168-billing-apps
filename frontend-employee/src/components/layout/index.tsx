'use client'

import { useAppDispatch, useAppSelector } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import Modal from '@/components/modal'
import ProductOrder from '@/components/ProductOrder'

interface NavItems {
  name: string
  href: string
}

interface LayoutProps {
  children: React.ReactNode
  navItems: NavItems[]
}

const Layout = ({ children, navItems }: LayoutProps) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isProductOrderModalOpen, setIsProductOrderModalOpen] = useState(false)
  const pathname = usePathname() || '/'
  const router = useRouter()
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { clearcurrentUserData } = useAppDispatch()
  
  // Get pending orders count from Redux
  const pendingOrdersCount = useAppSelector((state) => state.productOrder.pendingOrders.length)

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen)
  }
  const handleLogout = useCallback(() => {
    clearcurrentUserData()
    router.push('/auth/signin')
  }, [clearcurrentUserData, router])

  useEffect(() => {
    // Now that PersistGate handles loading, this check is reliable.
    // If there's no user, redirect.
    if (!user && pathname !== '/auth/signin') {
      handleLogout()
    }
  }, [user, router, pathname, handleLogout])

  const linkClass = useCallback(
    (activeRute: string) => {
      if (activeRute === pathname) {
        return 'bg-primary-cta text-white block rounded-lg p-3 transition duration-200 ease-in-out hover:opacity-90 hover:text-white'
      }
      return 'text-accent-silver block rounded-lg p-3 transition duration-200 ease-in-out hover:bg-primary-cta hover:text-white'
    },
    [pathname]
  )

  return (
    <div className="bg-primary-dark flex h-screen">
      <aside
        className={`bg-secondary-dark fixed inset-y-0 left-0 z-20 flex w-64 transform flex-col shadow-xl transition-transform duration-300 ease-in-out md:sticky md:top-0 md:h-screen ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}
      >
        <div className="flex items-center justify-between border-b border-gray-700 p-6">
          <Image
            src="/images/app-logo.png"
            alt="logo"
            width={120}
            height={120}
          />
          <button
            onClick={toggleSidebar}
            className={`text-gray-300 focus:outline-none md:hidden`}
          >
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              ></path>
            </svg>
          </button>
        </div>

        <nav className="grow overflow-y-auto p-4">
          <ul className="space-y-2">
            {navItems.map((item) => (
              <li key={item.name}>
                <Link
                  href={item.href}
                  className={linkClass(item.href)}
                  onClick={() => setIsSidebarOpen(false)}
                >
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-auto border-t border-gray-700 p-4">
          <button
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center justify-center rounded-lg py-3 text-lg font-semibold text-red-500 transition-transform duration-200"
          >
            <svg
              className="mr-2 h-5 w-5"
              fill="none"
              stroke="#fb2c36"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              ></path>
            </svg>
            Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-8 transition-all duration-300 ease-in-out">
        {isSidebarOpen && (
          <div
            className="bg-opacity-50 fixed inset-0 z-10 bg-black md:hidden"
            onClick={toggleSidebar}
          ></div>
        )}
        {/* Cart Button with Badge */}
        <button
          onClick={() => setIsProductOrderModalOpen(true)}
          className="fixed top-4 right-4 z-30 flex items-center rounded-md bg-gray-800 p-2 text-gray-300 focus:outline-none hover:bg-gray-700"
          aria-label="Open product orders"
        >
          <svg
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
            ></path>
          </svg>
          {pendingOrdersCount > 0 && (
            <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white">
              {pendingOrdersCount > 9 ? '9+' : pendingOrdersCount}
            </span>
          )}
        </button>

        <button
          onClick={toggleSidebar}
          className={`fixed top-4 left-4 z-30 rounded-md bg-gray-800 p-2 text-gray-300 focus:outline-none md:hidden ${isSidebarOpen ? 'hidden' : ''}`}
          aria-label="Open sidebar"
        >
          <svg
            className="h-8 w-8"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M4 6h16M4 12h16M4 18h16"
            ></path>
          </svg>
        </button>

        <div className="bg-secondary-dark/50 rounded-lg p-6 shadow-lg">
          {children}
        </div>
      </main>

      {/* Product Order Modal */}
      <Modal
        show={isProductOrderModalOpen}
        onClose={() => setIsProductOrderModalOpen(false)}
        extraClasses="overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-gray-700 pb-4">
          <h2 className="text-xl font-bold text-white">Pesanan Produk</h2>
          <button
            onClick={() => setIsProductOrderModalOpen(false)}
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-700 hover:text-white"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="mt-4">
          <ProductOrder />
        </div>
      </Modal>
    </div>
  )
}

export default Layout
