import Image from 'next/image'
import React from 'react'

interface AuthLayoutProps {
  children: React.ReactNode
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="blue-cyan-theme relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-primary-dark px-4 py-8">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-36 left-1/4 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="absolute -right-32 -bottom-36 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>
      <div className="relative z-10 flex w-full max-w-6xl items-center justify-center gap-16 xl:justify-between">
        <div className="w-full max-w-md">{children}</div>
        <div className="hidden max-w-xl flex-1 xl:block">
          <div className="mb-4 flex items-center justify-center">
            <Image
              src="/images/app-logo.png"
              alt="logo"
              width={360}
              height={360}
              className="drop-shadow-[0_16px_40px_rgba(34,211,238,0.12)]"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
