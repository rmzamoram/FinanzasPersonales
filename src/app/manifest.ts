import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Finanzas Personales',
    short_name: 'Finanzas',
    description: 'Ingresos y gastos del mes',
    lang: 'es-CR',
    start_url: '/',
    display: 'standalone',
    background_color: '#101513',
    theme_color: '#101513',
    icons: [
      { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
