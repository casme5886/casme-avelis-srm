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
    lines.push(await salesInsights(tenantId).catch(() => ''));
  }
  return lines.filter(Boolean).join('\n');
}

/** 30 kunlik tahlil (biznes maslahati uchun): eng yaxshi sotilganlar, qoldig'i bor-u sotilmayotganlar, kunlik o'rtacha. */
async function salesInsights(tenantId: string): Promise<string> {
  const db = createAdminClient();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const orders = (await safe<any[]>(
    db.from('orders').select('created_at, total_amount, order_items(product_id, quantity, subtotal, cost_price)').eq('tenant_id', tenantId).eq('status', 'completed').gte('created_at', since).limit(3000),
  )) ?? [];
  const by = new Map<string, { qty: number; rev: number; cost: number }>();
  let revenue = 0;
  for (const o of orders) {
    revenue += Number(o.total_amount ?? 0);
    for (const it of o.order_items ?? []) {
      if (!it.product_id) continue;
      const x = by.get(it.product_id) ?? { qty: 0, rev: 0, cost: 0 };
      x.qty += Number(it.quantity ?? 0);
      x.rev += Number(it.subtotal ?? 0);
      x.cost += Number(it.cost_price ?? 0) * Number(it.quantity ?? 0);
      by.set(it.product_id, x);
    }
  }
  const stock = (await safe<any[]>(db.from('warehouse_stock').select('product_id, total_quantity').eq('tenant_id', tenantId).gt('total_quantity', 0).limit(5000))) ?? [];
  const qtyOf = new Map<string, number>();
  for (const s of stock) qtyOf.set(s.product_id, (qtyOf.get(s.product_id) ?? 0) + Number(s.total_quantity ?? 0));
  const top = [...by.entries()].sort((a, b) => b[1].rev - a[1].rev).slice(0, 7);
  const idle = [...qtyOf.entries()].filter(([id]) => !by.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 7);
  const ids = [...new Set([...top.map((t) => t[0]), ...idle.map((t) => t[0])])];
  const names = new Map<string, { name: string; price: number; cost: number }>();
  if (ids.length) {
    const ps = (await safe<any[]>(db.from('products').select('id, name_i18n, sale_price, cost_price').in('id', ids))) ?? [];
    for (const p of ps) names.set(p.id, { name: String(p.name_i18n?.uz ?? p.name_i18n?.ru ?? '—').slice(0, 60), price: Number(p.sale_price ?? 0), cost: Number(p.cost_price ?? 0) });
  }
  const nm = (id: string) => names.get(id)?.name ?? 'mahsulot';
  const margin = (r: { rev: number; cost: number }) => (r.rev > 0 && r.cost > 0 ? ` (marja ~${Math.round(((r.rev - r.cost) / r.rev) * 100)}%)` : '');
  return [
    `30 kunlik tahlil: ${orders.length} ta sotuv, ${som(revenue)}, kuniga o'rtacha ${som(revenue / 30)}`,
    top.length ? `Eng yaxshi sotilganlar (30 kun): ${top.map(([id, r]) => `${nm(id)} — ${r.qty} dona, ${som(r.rev)}${margin(r)}`).join('; ')}` : "30 kunda sotuv yo'q",
    idle.length ? `Qoldig'i bor, lekin 30 kunda bitta ham sotilmagan: ${idle.map(([id, q]) => `${nm(id)} — ${q} dona omborda`).join('; ')}` : '',
  ].filter(Boolean).join('\n');
}
