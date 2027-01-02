import { tillsEnabled, ensurePersonalTill } from '@/lib/pos/personal-till';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createClient } from '@/lib/supabase/server';
import { getOpenShiftForTillAction } from '@/lib/actions/pos';
import { listEnabledPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { getCompanySettingsAction, getStorePageUrlAction } from '@/lib/actions/admin';
import { getTenantById } from '@/lib/tenant/server';
import { fail, handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

/**
 * Ilova ochilganda: foydalanuvchi, biznes, kassalar, tanlangan kassaning smenasi,
 * to'lov turlari va chek rekvizitlari.
 */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await getCurrentUser();
    if (!user) return fail('Sessiya tugagan — qayta kiring', 401);
    if (!['admin', 'menejer', 'kassir'].includes(user.role)) return fail("Kassa uchun ruxsat yo'q", 403);
    const supabase = await createClient();
    const tenant = user.tenantId ? await getTenantById(user.tenantId) : null;

    let q = supabase
      .from('tills')
      .select('id, name, branch_id, branches!inner(name, is_active)')
      .eq('is_active', true)
      .eq('branches.is_active', true)
      .order('name');
    if (!(await tillsEnabled())) {
      // Kassalar o'chirilgan — xodim faqat o'z shaxsiy kassasi(lari)da
      let bq = supabase.from('branches').select('id').eq('is_active', true);
      if (user.branchId) bq = bq.eq('id', user.branchId);
      const { data: brs } = await bq;
      const ids: string[] = [];
      for (const b of (brs ?? []) as { id: string }[]) { const id = await ensurePersonalTill(user, b.id); if (id) ids.push(id); }
      q = q.in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
    } else {
      q = q.is('owner_profile_id', null);
      if (user.tillId) q = q.eq('id', user.tillId);
      else if (user.branchId) q = q.eq('branch_id', user.branchId);
    }
    const { data: tillsRaw } = await q;
    const tills = ((tillsRaw ?? []) as any[])
      .map((t) => ({ id: t.id as string, name: t.name as string, branchId: t.branch_id as string, branch: (t.branches?.name as string) ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    const wanted = new URL(req.url).searchParams.get('tillId');
    const till = tills.find((t) => t.id === wanted) ?? (tills.length === 1 ? tills[0] : null);

    const [shift, payments, cs, storeUrl] = await Promise.all([
      till ? getOpenShiftForTillAction(till.id).catch(() => null) : Promise.resolve(null),
      listEnabledPaymentMethodsAction().catch(() => []),
      getCompanySettingsAction().catch(() => null),
      getStorePageUrlAction().catch(() => null),
    ]);
    const c = (cs ?? {}) as any;
    return ok({
      user: { id: user.id, name: user.fullName, role: user.role, canWholesale: user.canWholesale },
      tenant: tenant ? { id: tenant.id, name: tenant.name, slug: tenant.slug } : null,
      tills,
      till,
      shift: shift ? { id: (shift as any).id, openedAt: (shift as any).opened_at, openingCash: Number((shift as any).opening_cash ?? 0) } : null,
      payments: ((payments ?? []) as any[]).map((p) => ({ type: String(p.code), name: String(p.display_name ?? p.code) })),
      receipt: {
        name: c.company_name ?? tenant?.name ?? null,
        address: c.company_address ?? null,
        phone: c.company_phone ?? null,
        taxId: c.tax_id ?? null,
        legal: c.legal_entity_info ?? null,
        qr: c.receipt_qr_content || storeUrl || null,
        footer: c.receipt_footer_text ?? null,
        logo: c.company_logo_url ?? null,
      },
      bonus: { enabled: c.bonus_enabled !== false, percent: Number(c.bonus_percent ?? 0) },
      serverTime: new Date().toISOString(),
    });
  });
}
