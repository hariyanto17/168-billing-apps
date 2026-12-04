'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { useLogoutMutation, useMeQuery } from '@/lib/redux/api/auth'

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
  const pathname = usePathname() || '/'
  const router = useRouter()
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { clearcurrentUserData } = useAppDispatch()
  const { isLoading: isSessionLoading } = useMeQuery(undefined, {
    refetchOnMountOrArgChange: true,
  })
  const [logout] = useLogoutMutation()

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen)
  }
  const handleLogout = useCallback(() => {
    void logout()
    clearcurrentUserData()
    router.push('/auth/signin')
  }, [clearcurrentUserData, logout, router])

  useEffect(() => {
    // Now that PersistGate handles loading, this check is reliable.
    // If there's no user, redirect.
    if (
      !isSessionLoading &&
      (!user || user.role !== 'admin') &&
      pathname !== '/auth/signin'
    ) {
      handleLogout()
    }
  }, [user, router, pathname, handleLogout, isSessionLoading])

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
    <div className="blue-cyan-theme bg-primary-dark flex h-dvh">
      <aside
        className={`bg-secondary-dark fixed inset-y-0 left-0 z-20 flex w-64 transform flex-col border-r border-cyan-950/60 shadow-xl transition-transform duration-300 ease-in-out md:sticky md:top-0 md:h-dvh ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}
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

      <main className="min-w-0 flex-1 overflow-y-auto px-4 pt-16 pb-4 transition-all duration-300 ease-in-out md:p-8">
        {isSidebarOpen && (
          <div
            className="bg-opacity-50 fixed inset-0 z-10 bg-black md:hidden"
            onClick={toggleSidebar}
          ></div>
        )}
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

        <div className="min-h-full rounded-xl border border-cyan-950/60 bg-secondary-dark/60 p-4 shadow-xl sm:p-6">
          {children}
        </div>
      </main>
    </div>
  )
}

export default Layout
