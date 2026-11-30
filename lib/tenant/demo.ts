import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { provisionTenant } from '@/lib/tenant/provision';
import { MODULES } from '@/lib/tenant/plans';
import { clearTenantCache, SYSTEM_TENANT_SLUG } from '@/lib/tenant/server';

/**
 * Demo SRM — mijozlarga Merko'ni ko'rsatish uchun namunaviy biznes.
 * Unga faqat bosh admin admin paneldan kiradi (kirish sahifasida ham,
 * mijozlar ro'yxati va hisobotlarda ham ko'rinmaydi).
 */
export const DEMO_SLUG = 'demo-srm';

const CATEGORIES = ["Yuz parvarishi", 'Makiyaj', 'Soch parvarishi', 'Tana parvarishi', 'Parfyumeriya'];
const BRANDS = ['COSRX', 'Some By Mi', 'Missha', 'Innisfree', 'Etude', 'Laneige'];

// [nomi, kategoriya, brend, tannarx, sotuv narxi, kirim soni]
const PRODUCTS: [string, number, number, number, number, number][] = [
  ['Snail Mucin essensiyasi 100 ml', 0, 0, 95000, 159000, 24],
  ['Salicylic tozalovchi gel 150 ml', 0, 0, 62000, 99000, 30],
  ['AHA-BHA-PHA toner 150 ml', 0, 1, 78000, 129000, 18],
  ['Retinol serum 30 ml', 0, 1, 88000, 145000, 15],
  ['Green Tea namlovchi krem 50 ml', 0, 3, 105000, 169000, 20],
  ['Quyoshdan himoya SPF 50+ 50 ml', 0, 2, 70000, 115000, 35],
  ['Lip Sleeping Mask 20 g', 0, 5, 98000, 155000, 22],
  ['Water Bank krem 50 ml', 0, 5, 160000, 249000, 10],
  ['BB krem 21-ton 50 ml', 1, 2, 64000, 105000, 26],
  ['Kushon 23-ton', 1, 4, 120000, 189000, 12],
  ['Tint lab bo\'yog\'i', 1, 4, 38000, 65000, 40],
  ['Tush (maskara) qora', 1, 2, 52000, 89000, 25],
  ['Qosh qalami jigarrang', 1, 4, 24000, 42000, 45],
  ['Argan moyli shampun 500 ml', 2, 2, 72000, 119000, 20],
  ['Soch uchun niqob 200 ml', 2, 3, 66000, 109000, 16],
  ['Soch uchun moy 70 ml', 2, 3, 58000, 95000, 18],
  ['Tana loson 300 ml', 3, 3, 69000, 115000, 14],
  ['Qo\'l kremi 50 ml', 3, 3, 22000, 39000, 60],
  ['Dush geli 500 ml', 3, 1, 48000, 79000, 22],
  ['Atir "Rose" 50 ml', 4, 4, 210000, 329000, 8],
];

const CUSTOMERS: [string, string, number][] = [
  ['Malika Rahimova', '+998901112233', 18500],
  ['Dilnoza Karimova', '+998935557788', 42000],
  ['Shahzoda Aliyeva', '+998977001122', 6200],
  ['Nodira Usmonova', '+998909998877', 0],
  ['Sevara Toshpo\'latova', '+998946543210', 27300],
  ['Kamola Ergasheva', '+998911234567', 12900],
  ['Zarina Yusupova', '+998998765432', 3500],
  ['Madina Qodirova', '+998930001122', 51000],
];

export async function getDemoTenant() {
  const { data } = await createAdminClient().from('tenants').select('id, name, slug, created_at').eq('is_demo', true).maybeSingle();
  return data as { id: string; name: string; slug: string; created_at: string } | null;
}

/** Demo'ni noldan yaratadi (bor bo'lsa, avval to'liq o'chiradi) va namunaviy ma'lumot bilan to'ldiradi. */
export async function rebuildDemo(superadminId: string): Promise<{ id: string } | { error: string }> {
  const db = createAdminClient();
  const old = await getDemoTenant();
  const { data: sys } = await db.from('tenants').select('id').eq('slug', SYSTEM_TENANT_SLUG).single();
  const systemId = (sys as { id: string }).id;
  // Bosh admin hozir demo ichida bo'lsa — avval tizim hisobiga qaytaramiz.
  await db.from('profiles').update({ tenant_id: systemId, branch_id: null, till_id: null }).eq('id', superadminId).neq('tenant_id', systemId);
  if (old) {
    const { error } = await db.rpc('wipe_tenant', { p_tenant: old.id });
    if (error) return { error: error.message };
  }
  // Eski slug band bo'lib qolgan bo'lsa (is_demo belgisisiz), uni ham tozalaymiz.
  const { data: stale } = await db.from('tenants').select('id').eq('slug', DEMO_SLUG).maybeSingle();
  if (stale) await db.rpc('wipe_tenant', { p_tenant: (stale as { id: string }).id });

  const modules = Object.fromEntries(MODULES.map((m) => [m.key, true]));
  const r = await provisionTenant({
    name: "Merko Demo do'kon",
    slug: DEMO_SLUG,
    plan: 'Pro',
    maxStores: 3,
    monthlyPrice: 0,
    months: 0,
    adminName: 'Demo',
    adminPhone: '',
    adminPassword: '',
    modules,
    skipAdmin: true,
  });
  if ('error' in r) return { error: r.error };
  const tid = r.id;
  await db.from('tenants').update({ is_demo: true, expires_at: null, contact_phone: null, contact_name: null }).eq('id', tid);
  clearTenantCache();

  const tdb = createAdminClient(tid);
  const { data: wh } = await tdb.from('warehouses').select('id').eq('tenant_id', tid).limit(1).single();
  const warehouseId = (wh as { id: string }).id;

  // Kategoriyalar va brendlar
  const { data: cats } = await tdb.from('categories').insert(CATEGORIES.map((name) => ({ tenant_id: tid, name }))).select('id, name');
  const { data: brands } = await tdb.from('brands').insert(BRANDS.map((name) => ({ tenant_id: tid, name }))).select('id, name');
  const catId = (i: number) => (cats ?? []).find((c: any) => c.name === CATEGORIES[i])?.id ?? null;
  const brandId = (i: number) => (brands ?? []).find((b: any) => b.name === BRANDS[i])?.id ?? null;

  // Mahsulotlar
  const { data: prods, error: pErr } = await tdb
    .from('products')
    .insert(
      PRODUCTS.map(([name, c, b, cost, price], i) => ({
        tenant_id: tid,
        sku: `DEMO-${String(i + 1).padStart(3, '0')}`,
        barcode: `47800${String(1000000 + i * 7919).slice(-7)}`,
        name_i18n: { uz: name, ru: name },
        category_id: catId(c),
        brand_id: brandId(b),
        unit: 'dona',
        cost_price: cost,
        sale_price: price,
      }))
    )
    .select('id, sku, sale_price');
  if (pErr) return { error: `Mahsulotlar: ${pErr.message}` };
  const products = (prods ?? []) as { id: string; sku: string; sale_price: number }[];

  // Kirim: bosh admin vaqtincha demo biznesga bog'lanadi (kirim funksiyasi rolni tekshiradi).
  const homeTenant = systemId;
  await db.from('profiles').update({ tenant_id: tid }).eq('id', superadminId);
  try {
    for (const p of products) {
      const spec = PRODUCTS[Number(p.sku.slice(5)) - 1];
      await tdb.rpc('receive_stock_batch', {
        p_product_id: p.id,
        p_warehouse_id: warehouseId,
        p_quantity: spec[5],
        p_cost_price: spec[3],
        p_created_by: superadminId,
      });
    }

    // Mijozlar
    const { data: custs } = await tdb
      .from('customers')
      .insert(CUSTOMERS.map(([full_name, phone, bonus]) => ({ tenant_id: tid, full_name, phone, bonus_balance: bonus, source: 'offline' })))
      .select('id');
    const customerIds = ((custs ?? []) as { id: string }[]).map((c) => c.id);

    // Kassa smenasi (demo'da kassa darhol ishlashi uchun ochiq qoladi)
    const { data: till } = await tdb.from('tills').select('id').eq('tenant_id', tid).limit(1).single();
    const tillId = (till as { id: string }).id;
    const { data: shift } = await tdb
      .from('shifts')
      .insert({ tenant_id: tid, till_id: tillId, cashier_id: superadminId, opening_cash: 500000, started_at: new Date(Date.now() - 15 * 86400000).toISOString() })
      .select('id')
      .single();
    const shiftId = (shift as { id: string } | null)?.id ?? null;

    // So'nggi 14 kunlik sotuvlar
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 9301 + 49297) % 233280;
      return Math.floor((seed / 233280) * n);
    };
    const created: { id: string; day: number }[] = [];
    for (let i = 0; i < 36; i++) {
      const lines = 1 + rnd(3);
      const items: { product_id: string; quantity: number }[] = [];
      let total = 0;
      for (let k = 0; k < lines; k++) {
        const p = products[rnd(products.length)];
        if (items.some((x) => x.product_id === p.id)) continue;
        const q = 1 + rnd(2);
        items.push({ product_id: p.id, quantity: q });
        total += Number(p.sale_price) * q;
      }
      const payType = rnd(3) === 0 ? 'naqd' : 'karta';
      const args = {
        p_items: items,
        p_payments: [{ payment_type: payType, amount: total }],
        p_customer_id: rnd(2) === 0 && customerIds.length ? customerIds[rnd(customerIds.length)] : null,
        p_discount_amount: 0,
        p_immediate_fulfillment: true,
        p_bonus_redeem_amount: 0,
        p_cashier_id: superadminId,
        p_till_id: tillId,
        p_shift_id: shiftId,
      };
      let res = await tdb.rpc('create_order_core', { ...args, p_channel: 'offline' });
      if (res.error) {
        console.error('[demo] offline sotuv:', res.error.message);
        res = await tdb.rpc('create_order_core', { ...args, p_channel: 'api', p_till_id: null, p_shift_id: null });
      }
      if (res.error) console.error('[demo] sotuv:', res.error.message);
      if (res.error) continue;
      const row = Array.isArray(res.data) ? res.data[0] : res.data;
      const id = row?.out_order_id ?? row?.id;
      if (id) created.push({ id, day: rnd(14) });
    }
    // Sanalarni 14 kunga yoyamiz
    for (const o of created) {
      const at = new Date(Date.now() - o.day * 86400000 - rnd(8) * 3600000).toISOString();
      await tdb.from('orders').update({ created_at: at }).eq('id', o.id);
      await tdb.from('payments').update({ paid_at: at }).eq('order_id', o.id);
    }
  } finally {
    await db.from('profiles').update({ tenant_id: homeTenant }).eq('id', superadminId);
  }
  clearTenantCache();
  return { id: tid };
}
