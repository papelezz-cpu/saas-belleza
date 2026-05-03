import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { JetBrains_Mono } from 'next/font/google'
import { Toaster } from 'sonner'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
  weight: ['400', '500'],
})

export const metadata: Metadata = {
  title: 'BeautySaaS',
  description: 'Plataforma de gestión para negocios de belleza',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${jetbrainsMono.variable} dark h-full`}>
      <body className="min-h-full bg-[#09090b] text-[#fafafa] antialiased">
        {children}
        <Toaster
          richColors
          position="top-right"
          toastOptions={{
            style: { background: '#18181b', border: '1px solid #27272a', color: '#fafafa' },
          }}
        />
      </body>
    </html>
  )
}
