import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { RegistrarServiceWorker } from '@/componentes/RegistrarServiceWorker'
import { SCRIPT_TEMA } from '@/lib/tema'
import './globals.css'

export const metadata: Metadata = {
  title: 'Finanzas Personales',
  description: 'Ingresos y gastos del mes',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Finanzas', statusBarStyle: 'default' },
  icons: { icon: '/iconos/icono-192.png', apple: '/iconos/icono-180.png' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f6f4' },
    { media: '(prefers-color-scheme: dark)', color: '#101513' },
  ],
}

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    // El script de abajo agrega data-tema antes de que React tome la página.
    <html lang="es-CR" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  )
}
