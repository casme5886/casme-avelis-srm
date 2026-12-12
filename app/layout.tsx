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
import { SearchClear } from '@/components/ui/search-clear';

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
  // iPhone'da yozish maydoniga bosilganda sahifa kattalashib (zoom) ketmasin — Billz'dagidek
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

const ASSET_RECOVERY_SCRIPT = `(function(){
  var K='merko:asset-reload';
  function reload(){ try{ var t=+sessionStorage.getItem(K)||0; if(Date.now()-t<60000) return; sessionStorage.setItem(K, String(Date.now())); }catch(e){} location.reload(); }
  window.addEventListener('error', function(e){ var el=e.target; if(el && (el.tagName==='LINK'||el.tagName==='SCRIPT')){ var u=el.href||el.src||''; if(u.indexOf('/_next/static/')>=0) reload(); } }, true);
  window.addEventListener('unhandledrejection', function(e){ var m=String(e && e.reason && (e.reason.name||e.reason.message)||''); if(/ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module/i.test(m)) reload(); });
  window.addEventListener('load', function(){ setTimeout(function(){ try{ var v=getComputedStyle(document.documentElement).getPropertyValue('--rose'); if(!v || !v.trim()) reload(); }catch(e){} }, 300); });
})();`;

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
        {/*
          🩹 Yangilanish (deploy) paytida sahifa eski/yangi versiya fayllarini aralash olsa,
          dizayn (CSS) yuklanmay "oddiy matn" bo'lib qoladi. Shu holatda sahifa bir marta
          o'zi qayta yuklanadi (60 soniyada ko'pi bilan 1 marta).
        */}
        <script dangerouslySetInnerHTML={{ __html: ASSET_RECOVERY_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <Splash />
        <KeyboardDone />
        <LanguageProvider>
          {children}
          <ConfirmHost />
        <ScrollLockWatcher />
        <PwaRegister />
        <SearchClear />
        </LanguageProvider>
      </body>
    </html>
  );
}
