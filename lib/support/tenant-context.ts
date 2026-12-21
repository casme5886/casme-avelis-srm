import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLANS, TRIAL_PLAN, MODULES, moduleOn } from '@/lib/tenant/plans';

// AI support uchun biznesning O'Z hisobi haqida qisqa ma'lumot (faqat o'qish).
// Faqat shu biznesning tenant_id bo'yicha olinadi; sotuv raqamlari faqat admin/menejer so'raganda.
const TZ_OFF = 5 * 3600_000;
const dayStart = (back = 0) => {
  const d = new Date(Date.now() + TZ_OFF);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - TZ_OFF - back * 86400_000).toISOString();
};
const som = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ') + " so'm";
const tk = (iso: string) => new Date(iso).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function safe<T>(p: PromiseLike<{ data: T | null }>): Promise<T | null> {
  try { return (await p).data; } catch { return null; }
}

export async function tenantContext(tenantId: string, userId?: string | null): Promise<string> {
  const db = createAdminClient();
  const [tenant, me, staff, branches, tills, shifts, errors] = await Promise.all([
    safe<any>(db.from('tenants').select('name, plan_name, is_trial, expires_at, billing_period, status, modules, grace_days').eq('id', tenantId).maybeSingle()),
    userId ? safe<any>(db.from('profiles').select('full_name, role').eq('id', userId).maybeSingle()) : Promise.resolve(null),
    safe<any[]>(db.from('profiles').select('id, full_name, role, is_active, till_id, is_superadmin').eq('tenant_id', tenantId).limit(60)),
    safe<any[]>(db.from('branches').select('id, name, is_active').eq('tenant_id', tenantId)),
    safe<any[]>(db.from('tills').select('id, name, is_active').eq('tenant_id', tenantId)),
    safe<any[]>(db.from('shifts').select('till_id, cashier_id, started_at').eq('tenant_id', tenantId).eq('status', 'open').limit(20)),
    safe<any[]>(db.from('app_errors').select('path, message, created_at').eq('tenant_id', tenantId).gte('created_at', new Date(Date.now() - 86400_000).toISOString()).order('created_at', { ascending: false }).limit(5)),
  ]);
  if (!tenant) return '';
  const { count: productCount } = await db.from('products').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).is('deleted_at', null);
  const people = (staff ?? []).filter((p) => !p.is_superadmin);
  const tillName = new Map((tills ?? []).map((t) => [t.id, t.name]));
  const nameOf = new Map(people.map((p) => [p.id, p.full_name]));
  const plan = PLANS.find((p) => p.name === tenant.plan_name);
  const trial = tenant.plan_name === TRIAL_PLAN || tenant.is_trial;
  const daysLeft = tenant.expires_at ? Math.ceil((new Date(tenant.expires_at).getTime() - Date.now()) / 86400_000) : null;
  const off = MODULES.filter((m) => !moduleOn(tenant.modules, m.key)).map((m) => m.label);
  const lines = [
    `Biznes: ${tenant.name} · holati: ${tenant.status === 'blocked' ? "BLOKLANGAN (obuna to'lanmagan bo'lishi mumkin)" : 'faol'}`,
    `Tarif: ${trial ? 'Bepul sinov (Pro imkoniyatlari)' : tenant.plan_name}${tenant.billing_period === 'yearly' ? ' (yillik)' : ''}` +
      (tenant.expires_at ? ` · muddati: ${tenant.expires_at} (${daysLeft! >= 0 ? `${daysLeft} kun qoldi` : `${-daysLeft!} kun oldin tugagan`})` : ''),
    `Limitlar: do'konlar ${(branches ?? []).filter((b) => b.is_active).length}/${plan?.maxStores ?? '—'}, kassalar ${(tills ?? []).filter((t) => t.is_active).length}/${plan?.maxTills ?? 'cheksiz'}, faol xodimlar ${people.filter((p) => p.is_active).length}/${plan?.maxUsers ?? 'cheksiz'}`,
    off.length ? `O'chirilgan modullar: ${off.join(', ')}` : "Barcha modullar yoqilgan",
    me ? `Yozayotgan foydalanuvchi: ${me.full_name} (rol: ${me.role})` : '',
    `Xodimlar: ${people.slice(0, 25).map((p) => `${p.full_name} — ${p.role}${p.is_active ? '' : ' (o\'chirilgan)'}${p.till_id ? `, kassa: ${tillName.get(p.till_id) ?? '—'}` : ''}`).join('; ') || "yo'q"}`,
    `Ochiq smenalar: ${(shifts ?? []).map((s) => `${nameOf.get(s.cashier_id) ?? 'kassir'} — ${tillName.get(s.till_id) ?? 'kassa'}, ${tk(s.started_at)} dan`).join('; ') || "yo'q (hech bir kassada smena ochilmagan)"}`,
    `Mahsulotlar soni: ${productCount ?? 0}${(productCount ?? 0) === 0 ? " — YANGI BIZNES: hali mahsulot yo'q, birinchi qadamlarni (mahsulot qo'shish yoki Billz/Exceldan import, kassa, xodim) taklif qil" : ''}`,
    errors?.length ? `So'nggi 24 soatdagi xatolar: ${errors.map((e) => `${tk(e.created_at)} ${e.path ?? ''}: ${String(e.message ?? '').slice(0, 140)}`).join(' | ')}` : "So'nggi 24 soatda xato qayd etilmagan",
  ];
  if (me && ['admin', 'menejer'].includes(me.role)) {
    const [t0, t1] = await Promise.all([
      safe<any[]>(db.from('orders').select('total_amount').eq('tenant_id', tenantId).eq('status', 'completed').gte('created_at', dayStart(0)).limit(5000)),
      safe<any[]>(db.from('orders').select('total_amount').eq('tenant_id', tenantId).eq('status', 'completed').gte('created_at', dayStart(1)).lt('created_at', dayStart(0)).limit(5000)),
    ]);
    const sum = (xs: any[] | null) => (xs ?? []).reduce((a, o) => a + Number(o.total_amount ?? 0), 0);
    lines.push(`Sotuv: bugun ${t0?.length ?? 0} ta / ${som(sum(t0))}; kecha ${t1?.length ?? 0} ta / ${som(sum(t1))}`);
  }
  return lines.filter(Boolean).join('\n');
}
