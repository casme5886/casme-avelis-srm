import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { Landing } from '@/components/landing/landing';

const BASE = (process.env.APP_BASE_DOMAIN || 'merko.uz').toLowerCase();

function isMarketingHost() {
  const host = (headers().get('x-forwarded-host') || headers().get('host') || '').toLowerCase().split(':')[0];
  return host === BASE || host === `www.${BASE}`;
}

export async function generateMetadata({ searchParams }: { searchParams: { landing?: string } }): Promise<Metadata> {
  if (!isMarketingHost() && searchParams.landing === undefined) return {};
  return {
    title: "Merko — do'kon uchun kassa, ombor va mijozlar bitta telefonda",
    description:
      "Telefonda kassa, ombor va qoldiq, mahsulot variantlari, Excel'dan yuklash. Mijozlar chek va bonusni Telegramda oladi. 14 kun bepul.",
    openGraph: {
      title: 'Merko — savdo boshqaruv tizimi',
      description: "Kassa, ombor va mijozlar bitta telefonda. 14 kun bepul sinab ko'ring.",
      url: `https://${BASE}`,
      siteName: 'Merko',
      locale: 'uz_UZ',
      type: 'website',
    },
  };
}

export default async function RootPage({ searchParams }: { searchParams: { landing?: string } }) {
  if (isMarketingHost() || searchParams.landing !== undefined) {
    return (
      <Landing
        supportPhone={process.env.SUPPORT_PHONE || '+998979494499'}
        supportTelegram={process.env.SUPPORT_TELEGRAM || ''}
      />
    );
  }

  const user = await getCurrentUser();
  if (user) redirect('/dashboard');
  redirect('/login');
}
