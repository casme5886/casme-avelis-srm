import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { MerkoLogo } from '@/components/brand/merko-logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-porcelain px-4">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="flex justify-center">
            <MerkoLogo height={48} />
          </h1>
          <p className="mt-3 text-sm text-warm-gray">Casme & Avelis</p>
        </div>
        {children}
      </div>
    </div>
  );
}
