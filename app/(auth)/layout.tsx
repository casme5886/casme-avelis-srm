import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { headers } from 'next/headers';
import { MerkoLogo } from '@/components/brand/merko-logo';
import { T } from '@/components/i18n/t-text';
import { getTenantByHost, hostToSlug, ADMIN_SUBDOMAIN } from '@/lib/tenant/server';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // Manzilga qarab do'kon nomi (masalan lola.merko.uz → "Lola Kosmetika").
  const host = (await headers()).get('x-forwarded-host') || (await headers()).get('host') || '';
  let subtitle: string | null = null;
  try {
    subtitle = hostToSlug(host) === ADMIN_SUBDOMAIN ? 'Admin panel' : (await getTenantByHost(host))?.name ?? null;
  } catch {
    subtitle = null;
  }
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
          {subtitle && <p className="mt-3 text-sm text-warm-gray">{subtitle}</p>}
        </div>
        {children}
        <p className="mt-6 text-center text-[12px] leading-relaxed text-warm-gray">
          <T k="auth_consent_1" />{' '}
          <a href="/oferta" className="text-rose">
            <T k="auth_offer" />
          </a>{' '}
          <T k="auth_and" />{' '}
          <a href="/privacy" className="text-rose">
            <T k="auth_privacy" />
          </a>
          <T k="auth_consent_2" />
        </p>
      </div>
    </div>
  );
}
