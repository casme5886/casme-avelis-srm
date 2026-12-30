/** @type {import('next').NextConfig} */
// Har bir build o'z belgisiga ega: ochiq turgan eski sahifa yangi versiyani sezib, o'zini yangilaydi
const BUILD_ID = process.env.SOURCE_COMMIT || String(Date.now());

const nextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  // Docker (uy serveri) uchun: kichik mustaqil build
  ...(process.env.BUILD_STANDALONE ? { output: 'standalone' } : {}),
  // Brauzer xatolarini aniq fayl/qatorga bog'lash uchun source map yaratiladi, lekin build'dan keyin
  // ochiq papkadan yashirin joyga ko'chiriladi (scripts/private-sourcemaps.mjs) — kod tashqariga chiqmaydi.
  productionBrowserSourceMaps: !!process.env.BUILD_STANDALONE,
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
    // Ochilgan sahifalarni ilova 30 soniya eslab qoladi: orqaga qaytish va bo'limlar orasida o'tish bir zumda
    staleTimes: { dynamic: 30, static: 180 },
    serverActions: {
      // POS savatidagi ko'p mahsulotli order va rasm URL'lari uchun
      // standart 1mb chegarasi ba'zan yetmasligi mumkin
      bodySizeLimit: '5mb',
      allowedOrigins: ['merko.uz', '*.merko.uz'],
    },
  },
};

module.exports = nextConfig;
