import { MetadataRoute } from 'next'

const config = {
  name: 'Alvaro Billiard',
  short_name: 'Alvaro Billiard',
  description: 'Database management system',
  theme_color: '#000000',
  background_color: '#ffffff',
  icons: [
    {
      src: '/icon-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any' as const,
    },
    {
      src: '/icon-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any' as const,
    },
  ],
}

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: config.name,
    short_name: config.short_name,
    description: config.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: config.background_color,
    theme_color: config.theme_color,
    icons: config.icons,
  }
}
