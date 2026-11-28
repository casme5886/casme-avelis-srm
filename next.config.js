/** @type {import('next').NextConfig} */
const nextConfig = {
  // Docker (uy serveri) uchun: kichik mustaqil build
  ...(process.env.BUILD_STANDALONE ? { output: 'standalone' } : {}),
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'srm-images.casme.uz',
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
      allowedOrigins: ['srm.casme.uz'],
    },
  },
};

module.exports = nextConfig;
