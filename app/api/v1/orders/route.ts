import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, dbError, isoParam, list, paging, tdb, withApi } from '@/lib/api/auth';
import { ORDER_SELECT, shapeOrder } from '@/lib/api/shape';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/orders — sotuvlar/buyurtmalar (mahsulotlari va to'lovlari bilan).
 *   ?from=ISO &to=ISO &updated_since=ISO &status= &warehouse_id= &customer_id= &channel= &limit &offset
 */
export const GET = withApi({ resource: 'orders' }, async (req, ctx) => {
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;
  const wh = sp.get('warehouse_id');
  if (wh && ctx.warehouseIds && !ctx.warehouseIds.includes(wh)) return apiError(403, 'forbidden', "Bu omborga ruxsat yo'q");

  let q = tdb(ctx)
    .from('orders')
    .select(ORDER_SELECT, { count: 'exact' })
    .eq('tenant_id', ctx.tenant.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const from = isoParam(req, 'from');
  const to = isoParam(req, 'to');
  const since = isoParam(req, 'updated_since');
  if (from) q = q.gte('created_at', from);
  if (to) q = q.lte('created_at', to);
  if (since) q = q.gte('updated_at', since);
  if (sp.get('status')) q = q.eq('status', sp.get('status')!);
  if (sp.get('channel')) q = q.eq('channel', sp.get('channel')!);
  if (wh) q = q.eq('warehouse_id', wh);
  else if (ctx.warehouseIds) q = q.in('warehouse_id', ctx.warehouseIds);
  if (sp.get('customer_id')) q = q.eq('customer_id', sp.get('customer_id')!);

  const { data, error, count } = await q;
  if (error) return dbError(error.message);
  return list((data ?? []).map(shapeOrder), limit, offset, count);
});

const itemSchema = z
  .object({
    product_id: z.string().uuid().optional(),
    sku: z.string().min(1).optional(),
    barcode: z.string().min(1).optional(),
    quantity: z.number().positive(),
  })
  .refine((i) => i.product_id || i.sku || i.barcode, { message: 'product_id, sku yoki barcode kerak' });

const bodySchema = z.object({
  external_id: z.string().trim().min(1).max(100),
  warehouse_id: z.string().uuid().optional(),
  customer: z
    .object({
      phone: z.string().min(7).max(20),
      name: z.string().trim().max(120).optional(),
      address: z.string().max(300).optional(),
    })
    .optional(),
  items: z.array(itemSchema).min(1).max(200),
  payments: z.array(z.object({ type: z.string().min(1).max(40), amount: z.number().positive() })).max(10).default([]),
  /** To'lovlar berilmasa — butun summa shu to'lov turi bilan to'langan deb yoziladi (masalan marketplace sotuvi: «Marketplace»). */
  paid_by: z.string().trim().min(1).max(40).optional(),
  discount_amount: z.number().min(0).default(0),
  delivery_address: z.string().max(500).optional(),
  comment: z.string().max(1000).optional(),
  /** true — darhol sotilgan (qoldiq hozir kamayadi); false — yangi buyurtma (qoldiq band qilinadi). */
  fulfill: z.boolean().default(false),
});

/**
 * POST /api/v1/orders — tashqi tizimdan buyurtma yaratish.
 * Bir xil external_id bilan qayta yuborilsa, yangi buyurtma yaratilmaydi —
 * avvalgisi qaytadi (200). Yangi yaratilsa — 201.
 */
export const POST = withApi({ scope: 'write', resource: 'orders' }, async (req, ctx) => {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return apiError(400, 'invalid_json', 'JSON formatida xato');
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return apiError(422, 'validation_error', `${i.path.join('.') || 'body'}: ${i.message}`);
  }
  const b = parsed.data;
  const db = tdb(ctx);
  const tid = ctx.tenant.id;

  // Takroriy so'rov — avvalgi buyurtmani qaytaramiz.
  const { data: prev } = await db.from('external_order_map').select('order_id').eq('tenant_id', tid).eq('channel', 'api').eq('external_order_id', b.external_id).maybeSingle();
  if (prev) {
    const { data } = await db.from('orders').select(ORDER_SELECT).eq('id', (prev as any).order_id).eq('tenant_id', tid).maybeSingle();
    return NextResponse.json({ data: data ? shapeOrder(data) : null, duplicate: true }, { status: 200 });
  }

  // Ombor: so'ralgan yoki kalitga ruxsat berilgan birinchisi.
  let warehouseId = b.warehouse_id ?? null;
  if (warehouseId && ctx.warehouseIds && !ctx.warehouseIds.includes(warehouseId)) return apiError(403, 'forbidden', "Bu omborga ruxsat yo'q");
  if (!warehouseId && ctx.warehouseIds) warehouseId = ctx.warehouseIds[0];
  if (warehouseId) {
    const { data: w } = await db.from('warehouses').select('id').eq('id', warehouseId).eq('tenant_id', tid).eq('is_active', true).maybeSingle();
    if (!w) return apiError(422, 'validation_error', 'warehouse_id: ombor topilmadi');
  }

  // Mahsulotlarni aniqlash.
  const { data: prods, error: pErr } = await db
    .from('products')
    .select('id, sku, barcode, is_variant_parent, sale_price')
    .eq('tenant_id', tid)
    .is('deleted_at', null)
    .or(
      [
        ...b.items.filter((i) => i.product_id).map((i) => `id.eq.${i.product_id}`),
        ...b.items.filter((i) => i.sku).map((i) => `sku.eq."${i.sku!.replace(/"/g, '')}"`),
        ...b.items.filter((i) => i.barcode).map((i) => `barcode.eq."${i.barcode!.replace(/"/g, '')}"`),
      ].join(',')
    );
  if (pErr) return dbError(pErr.message);
  const rows = (prods ?? []) as { id: string; sku: string; barcode: string | null; is_variant_parent: boolean | null; sale_price: number | null }[];
  const items: { product_id: string; quantity: number }[] = [];
  const missing: string[] = [];
  for (const i of b.items) {
    const p = rows.find((r) => (i.product_id && r.id === i.product_id) || (i.sku && r.sku === i.sku) || (i.barcode && r.barcode === i.barcode));
    if (!p) missing.push(i.sku || i.barcode || i.product_id!);
    else if (p.is_variant_parent) return apiError(422, 'validation_error', `${p.sku}: bu umumiy mahsulot — aniq variantini yuboring`);
    else items.push({ product_id: p.id, quantity: i.quantity });
  }
  if (missing.length) return apiError(422, 'product_not_found', `Mahsulot topilmadi: ${missing.join(', ')}`);

  // Mijoz: telefon bo'yicha topamiz yoki yaratamiz.
  let customerId: string | null = null;
  if (b.customer) {
    const digits = b.customer.phone.replace(/[^\d]/g, '');
    if (digits.length < 9) return apiError(422, 'validation_error', "customer.phone: telefon raqami noto'g'ri");
    const { data: c } = await db.from('customers').select('id').eq('tenant_id', tid).is('deleted_at', null).like('phone', `%${digits.slice(-9)}`).limit(1).maybeSingle();
    if (c) customerId = (c as any).id;
    else {
      const phone = digits.length === 9 ? `+998${digits}` : `+${digits}`;
      const { data: nc, error: cErr } = await db
        .from('customers')
        .insert({ tenant_id: tid, full_name: b.customer.name || phone, phone, address: b.customer.address ?? null, source: 'api' })
        .select('id')
        .single();
      if (cErr) return dbError(cErr.message);
      customerId = (nc as any).id;
    }
  }

  // paid_by: to'lov berilmagan bo'lsa — butun summa to'langan (aks holda qarz deb hisoblanib, mijoz talab qilinardi)
  let payments = b.payments.map((p) => ({ payment_type: p.type, amount: p.amount }));
  if (!payments.length && b.paid_by) {
    const total = items.reduce((s, i) => s + Number(rows.find((r) => r.id === i.product_id)?.sale_price ?? 0) * i.quantity, 0) - b.discount_amount;
    if (total > 0) payments = [{ payment_type: b.paid_by, amount: Math.round(total * 100) / 100 }];
  }

  // Ombordan chiqim (fulfill) faol xodim nomidan yoziladi — API kaliti uchun biznesning bosh admini
  const { tenantActorId } = await import('@/lib/shop-orders/server');
  const cashier = await tenantActorId(tid);
  const { data: created, error } = await db.rpc('create_order_core', {
    p_channel: 'api',
    p_cashier_id: cashier,
    p_items: items,
    p_payments: payments,
    p_customer_id: customerId,
    p_discount_amount: b.discount_amount,
    p_external_order_id: b.external_id,
    p_raw_webhook_payload: { ...b, warehouse_id: warehouseId },
    p_immediate_fulfillment: b.fulfill,
    p_delivery_address: b.delivery_address ?? b.customer?.address ?? null,
    p_comment: b.comment ?? null,
    p_bonus_redeem_amount: 0,
  });
  if (error) {
    const msg = error.message || '';
    if (/yetarli|insufficient|remaining_quantity|available/i.test(msg)) return apiError(409, 'insufficient_stock', msg);
    return apiError(422, 'order_rejected', msg);
  }

  const row = Array.isArray(created) ? created[0] : created;
  const orderId = row?.id ?? row?.out_order_id;
  const { data } = await db.from('orders').select(ORDER_SELECT).eq('id', orderId).eq('tenant_id', tid).maybeSingle();
  return NextResponse.json({ data: data ? shapeOrder(data) : row }, { status: 201 });
});
