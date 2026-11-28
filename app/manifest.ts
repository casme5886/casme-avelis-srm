import type { MetadataRoute } from 'next';

/** Telefon bosh ekraniga qo'shilganda: nomi va belgisi. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Merko',
    short_name: 'Merko',
    description: "Savdo, kassa va ombor boshqaruvi",
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#F2F2F7',
    theme_color: '#4745DB',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
