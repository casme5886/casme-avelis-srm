/** @type {import('next').NextConfig} */
const nextConfig = {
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
    serverActions: {
      // POS savatidagi ko'p mahsulotli order va rasm URL'lari uchun
      // standart 1mb chegarasi ba'zan yetmasligi mumkin
      bodySizeLimit: '5mb',
    },
  },
};

module.exports = nextConfig;
