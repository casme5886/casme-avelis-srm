import { THEME_INIT_SCRIPT } from '@/lib/theme/theme';
import type { Metadata, Viewport } from 'next';
import { Inter, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { LanguageProvider } from '@/lib/i18n/language-context';
import { ScrollLockWatcher } from '@/components/ui/scroll-lock-watcher';
import { ConfirmHost } from '@/components/ui/confirm-dialog';
import { PwaRegister } from '@/components/pwa/pwa-register';
import { Splash } from '@/components/brand/splash';
import { KeyboardDone } from '@/components/layout/keyboard-done';

// iOS uslubi: asosiy shrift — qurilmaning tizim shrifti (iPhone/Mac'da SF Pro).
// Inter faqat SF yo'q qurilmalar (Windows/Android) uchun zaxira.
const sans = Inter({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-inter',
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Merko',
  description: 'Kosmetika savdosi uchun boshqaruv tizimi',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  applicationName: 'Merko',
  appleWebApp: { title: 'Merko', capable: true, statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/*
          ✅ DARK MODE — FOUC (Flash of Unstyled Content) oldini olish.
          React hydratsiyasidan OLDIN, brauzer birinchi rasm chizishidan
          oldin ishga tushadi — shuning uchun "avval yorug', keyin
          birdaniga qorong'i" miltillashi bo'lmaydi. `suppressHydration
          Warning` <html>da SHART, chunki bu skript className/attributni
          server render'dan keyin o'zgartiradi (React buni "nomuvofiqlik"
          deb hisoblamasligi uchun).
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: THEME_INIT_SCRIPT,
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <Splash />
        <KeyboardDone />
        <LanguageProvider>
          {children}
          <ConfirmHost />
        <ScrollLockWatcher />
        <PwaRegister />
        </LanguageProvider>
      </body>
    </html>
  );
}
