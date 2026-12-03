import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createClient } from '@/lib/supabase/server';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { SubscriptionView } from '@/components/settings/subscription-view';
import { ReferralCard } from '@/components/settings/referral-card';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function SubscriptionPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' || user.branchId) return <AdminOnlyCard />;

  const supabase = await createClient();
  const [{ data: tenant }, { data: payments }, { count }] = await Promise.all([
    supabase.from('tenants').select('name, slug, plan_name, max_stores, monthly_price, expires_at, status, modules, is_trial, billing_period').maybeSingle(),
    supabase.from('tenant_payments').select('id, amount, months, paid_at, note').order('paid_at', { ascending: false }),
    supabase.from('branches').select('id', { count: 'exact', head: true }).eq('is_active', true),
  ]);

  const { data: bonusRow } = await createAdminClient().from('platform_settings').select('value').eq('key', 'referral_bonus_months').maybeSingle();
  const bonusMonths = Number((bonusRow as any)?.value ?? 1) || 0;
  const base = `https://${(process.env.APP_BASE_DOMAIN || 'merko.uz').toLowerCase()}`;
  const slug = (tenant as any)?.slug as string | undefined;

  return (
    <>
    <SubscriptionView
      tenant={(tenant as any) ?? null}
      payments={(payments ?? []) as any}
      storesUsed={count ?? 0}
      supportPhone={process.env.SUPPORT_PHONE || '+998979494499'}
      supportTelegram={process.env.SUPPORT_TELEGRAM || ''}
    />
    {slug && (
      <div className="mx-auto mt-3 max-w-2xl">
        <ReferralCard link={`${base}/?ref=${slug}`} months={bonusMonths} />
      </div>
    )}
    </>
  );
}
