/** @type {import('next').NextConfig} */
const nextConfig = {
  // Docker (uy serveri) uchun: kichik mustaqil build
  ...(process.env.BUILD_STANDALONE ? { output: 'standalone' } : {}),
  images: {
    // next/image ishlatilmaydi — rasm optimallashtirgich (Next 14'da xavfsizlik zaifliklari bor) o'chirilgan.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      // Mahsulot rasmlari (Cloudflare R2): R2_PUBLIC_URL domeni va merko.uz subdomenlari
      ...(process.env.R2_PUBLIC_URL ? [{ protocol: 'https', hostname: new URL(process.env.R2_PUBLIC_URL).hostname, pathname: '/**' }] : []),
      {
        protocol: 'https',
        hostname: '*.merko.uz',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    instrumentationHook: true,
    serverActions: {
      // POS savatidagi ko'p mahsulotli order va rasm URL'lari uchun
      // standart 1mb chegarasi ba'zan yetmasligi mumkin
      bodySizeLimit: '5mb',
      allowedOrigins: ['merko.uz', '*.merko.uz'],
    },
  },
};

module.exports = nextConfig;
