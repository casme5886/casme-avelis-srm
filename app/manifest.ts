import type { MetadataRoute } from 'next';

/** Telefon bosh ekraniga o'rnatilganda (PWA): nomi, belgisi, tezkor havolalar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/dashboard',
    name: 'Merko — savdo va ombor',
    short_name: 'Merko',
    description: 'Kassa, ombor va mijozlar bitta telefonda',
    lang: 'uz',
    start_url: '/dashboard?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    categories: ['business', 'productivity', 'finance'],
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Sotuv', short_name: 'Sotuv', url: '/pos', icons: [{ src: '/brand/icon-192.png', sizes: '192x192' }] },
      { name: 'Mahsulotlar', short_name: 'Mahsulotlar', url: '/products', icons: [{ src: '/brand/icon-192.png', sizes: '192x192' }] },
      { name: 'Mijozlar', short_name: 'Mijozlar', url: '/customers', icons: [{ src: '/brand/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
