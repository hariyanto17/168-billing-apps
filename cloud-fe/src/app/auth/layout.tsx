import Image from 'next/image'
import React from 'react'

interface AuthLayoutProps {
  children: React.ReactNode
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="bg-primary-dark relative h-dvh max-h-dvh w-full max-w-dvw">
      <div className="absolute flex h-full w-full items-center justify-center xl:justify-evenly">
        <div className="min-w-80 rounded-4xl bg-gray-900">{children}</div>
        <div className="hidden min-w-72 xl:inline">
          <div className="mb-4 flex items-center justify-center">
            <Image
              src="/images/app-logo.png"
              alt="logo"
              width={360}
              height={360}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
