import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import * as ai from '@/lib/support/ai-support';

// 🏬 Ombor agenti (AI Agent Markazi) uchun — FAQAT O'QISH:
//   GET               → bizneslar ro'yxati (Sardor o'z biznesini bir marta tanlaydi)
//   GET ?tenant=<id>  → shu biznesning mahsulotlari: nom, SKU, shtrix-kodlar va omborlardagi jami qoldiq
// Agent bu ma'lumot bilan Uzum/WB/Ozon mahsulotlarini Merko mahsuloti bilan bog'laydi va qoldiqni tenglashtiradi.
// Kalit — support agenti bilan bir xil (x-agent-token).
export const dynamic = 'force-dynamic';

const nameOf = (n: unknown): string => {
  if (!n) return '';
  if (typeof n === 'string') return n;
  const o = n as Record<string, string>;
  return o.uz || o.ru || o.en || Object.values(o)[0] || '';
};

export async function GET(req: Request) {
  if (!(await ai.checkAgentToken(req.headers.get('x-agent-token')))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const tenant = new URL(req.url).searchParams.get('tenant');
  const db = createAdminClient();

  if (!tenant) {
    const { data, error } = await db.from('tenants').select('id, name, slug').not('is_demo', 'is', true).order('created_at', { ascending: true }).limit(300);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ tenants: data ?? [] });
  }
  if (!/^[0-9a-f-]{36}$/i.test(tenant)) return NextResponse.json({ error: 'tenant noto‘g‘ri' }, { status: 400 });

  const products: any[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await db
      .from('products')
      .select('id, sku, name_i18n, barcode, extra_barcodes, is_active')
      .eq('tenant_id', tenant)
      .is('deleted_at', null)
      .order('id')
      .range(from, from + 999);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    products.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const stock = new Map<string, number>();
  for (let from = 0; from < 200_000; from += 1000) {
    const { data, error } = await db
      .from('stock_batches')
      .select('product_id, remaining_quantity')
      .eq('tenant_id', tenant)
      .gt('remaining_quantity', 0)
      .order('id')
      .range(from, from + 999);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    for (const b of data ?? []) stock.set(b.product_id, (stock.get(b.product_id) ?? 0) + Number(b.remaining_quantity ?? 0));
    if ((data ?? []).length < 1000) break;
  }
  return NextResponse.json({
    at: new Date().toISOString(),
    products: products.map((p) => ({
      id: p.id,
      sku: p.sku ?? null,
      name: nameOf(p.name_i18n).slice(0, 160),
      barcodes: [p.barcode, ...(Array.isArray(p.extra_barcodes) ? p.extra_barcodes : [])].filter(Boolean).map(String),
      active: p.is_active !== false,
      stock: Math.max(0, Math.floor(stock.get(p.id) ?? 0)),
    })),
  });
}
