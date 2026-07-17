import { LanguageSwitcher } from '@/components/layout/language-switcher';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-porcelain px-4">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="font-display text-2xl font-medium text-ink">Casme & Avelis</h1>
          <p className="mt-1 text-sm text-warm-gray">SRM boshqaruv paneli</p>
        </div>
        {children}
      </div>
    </div>
  );
}
