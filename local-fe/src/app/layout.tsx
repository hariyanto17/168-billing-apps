import { ReduxProvider } from '@/lib/redux/ReduxProvider'
import type { Metadata } from 'next'
import Alert from '@/components/alert'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'Alvaro Billiard',
  description: 'Aplikasi Manajemen Karyawan dan Keuangan',
  manifest: '/manifest.json',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="id">
      <head>
        <meta
          name="viewport"
          content="minimum-scale=1, initial-scale=1, width=device-width, shrink-to-fit=no, user-scalable=no, viewport-fit=cover"
        />
        <meta name="application-name" content="Alvaro Billiard" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Alvaro Billiard" />
        <link rel="apple-touch-icon" href="/icon-192x192.png" />
        <meta name="theme-color" content="#071426" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} blue-cyan-theme antialiased`}
      >
        <ReduxProvider>
          <Alert />
          {children}
        </ReduxProvider>
      </body>
    </html>
  )
}
