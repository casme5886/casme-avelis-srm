import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getWebhookTenantId } from '@/lib/tenant/server';
import type { ExternalOrderPayload } from '@/lib/types/webhook-payloads';
import { safeNotify, notifyAdmins } from '@/lib/telegram/notify';
import { newOrderTemplate } from '@/lib/telegram/templates';
import { logWebhookError, getRequestId } from '@/lib/webhooks/audit';
import { verifyWebhookSignature } from '@/lib/webhooks/signature';

/**
 * Casme Savdo'dan kelgan buyurtma webhook'i.
 *
 * BU ROUTE HANDLER — SESSIYASIZ ISHLAYDI (Casme serveri Supabase Auth
 * orqali kirmaydi). Shuning uchun:
 *   1) `requireRole()` BU YERDA ISHLATILMAYDI — chunki foydalanuvchi
 *      profili umuman yo'q. Buning o'rniga so'rovning HAQIQIYLIGI
 *      HMAC imzo orqali tekshiriladi (pastda).
 *   2) `createAdminClient()` (service-role, RLS bypass) ishlatiladi.
 *
 * ✅ AUDIT: HAR BIR xato yo'li (imzo, JSON, SKU, RPC, kutilmagan
 * exception) `logWebhookError()` orqali `audit_logs`ga yoziladi —
 * source/error/payload/timestamp/request_id bilan.
 */
export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  const rawBody = await request.text();

  try {
    const signature = request.headers.get('x-casme-signature');

    if (!verifyWebhookSignature(rawBody, signature, process.env.CASME_WEBHOOK_SECRET)) {
      await logWebhookError({
        source: 'casme',
        error: 'Imzo noto\'g\'ri yoki mavjud emas',
        payload: rawBody.slice(0, 2000), // haddan tashqari katta payload'ni cheklab yozamiz
        requestId,
      });
      return NextResponse.json({ error: 'Imzo noto\'g\'ri' }, { status: 401 });
    }

    let payload: ExternalOrderPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      await logWebhookError({
        source: 'casme',
        error: 'JSON formatida xato',
        payload: rawBody.slice(0, 2000),
        requestId,
      });
      return NextResponse.json({ error: 'JSON formatida xato' }, { status: 400 });
    }

    const tenantId = await getWebhookTenantId();
    const supabase = createAdminClient(tenantId);

    const skus = payload.items.map((i) => i.product_sku);
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, sku')
      .in('sku', skus)
      .eq('tenant_id', tenantId ?? '');

    if (productsError) {
      await logWebhookError({ source: 'casme', error: productsError.message, payload, requestId });
      return NextResponse.json({ error: productsError.message }, { status: 500 });
    }

    const skuToId = new Map(products.map((p) => [p.sku, p.id]));
    const missingSkus = skus.filter((sku) => !skuToId.has(sku));
    if (missingSkus.length > 0) {
      const errorMsg = `Quyidagi SKU'lar topilmadi: ${missingSkus.join(', ')}`;
      await logWebhookError({ source: 'casme', error: errorMsg, payload, requestId });
      return NextResponse.json({ error: errorMsg }, { status: 422 });
    }

    let customerId: string;
    const { data: existingCustomer } = await supabase
      .from('customers')
      .select('id')
      .eq('phone', payload.customer.phone)
      .eq('tenant_id', tenantId ?? '')
      .maybeSingle();

    if (existingCustomer) {
      customerId = existingCustomer.id;
    } else {
      const { data: newCustomer, error: customerError } = await supabase
        .from('customers')
        .insert({
          full_name: payload.customer.full_name,
          phone: payload.customer.phone,
          address: payload.customer.address ?? null,
          source: 'casme',
        })
        .select('id')
        .single();

      if (customerError) {
        await logWebhookError({ source: 'casme', error: customerError.message, payload, requestId });
        return NextResponse.json({ error: customerError.message }, { status: 500 });
      }
      customerId = newCustomer.id;
    }

    const { data: existingMapping } = await supabase
      .from('external_order_map')
      .select('order_id')
      .eq('channel', 'casme')
      .eq('external_order_id', payload.order_id)
      .eq('tenant_id', tenantId ?? '')
      .maybeSingle();

    const isNewOrder = !existingMapping;

    const { data, error } = await supabase.rpc('create_online_order', {
      p_channel: 'casme',
      p_external_order_id: payload.order_id,
      p_items: payload.items.map((i) => ({
        product_id: skuToId.get(i.product_sku),
        quantity: i.quantity,
      })),
      p_customer_id: customerId,
      p_payments: payload.payment
        ? [{ payment_type: payload.payment.type, amount: payload.payment.amount }]
        : [],
      p_delivery_address: payload.delivery_address ?? null,
      p_comment: payload.comment ?? null,
      p_raw_webhook_payload: payload,
    });

    if (error) {
      await logWebhookError({ source: 'casme', error: error.message, payload, requestId });
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const order = data[0];

    if (isNewOrder) {
      await safeNotify(() =>
        notifyAdmins(
          newOrderTemplate({
            orderNumber: order.out_order_number,
            channel: 'casme',
            totalAmount: Number(order.out_total_amount),
            itemCount: payload.items.length,
            customerName: payload.customer.full_name,
          }),
          { relatedType: 'new_order', relatedId: order.out_order_id }
        )
      );
    }

    return NextResponse.json({ success: true, order }, { status: 201 });
  } catch (err) {
    // ✅ KUTILMAGAN EXCEPTION — yuqoridagi aniq xato yo'llari qamrab
    // olmagan har qanday holat (masalan tarmoq, tip xatosi) shu yerda
    // ushlanadi va audit qilinadi — webhook route HECH QACHON
    // "jimgina" qulamasligi kerak.
    const message = err instanceof Error ? err.message : 'Noma\'lum kutilmagan xato';
    await logWebhookError({ source: 'casme', error: message, payload: rawBody.slice(0, 2000), requestId });
    return NextResponse.json({ error: 'Ichki xato' }, { status: 500 });
  }
}

/**
 * ⚠️ Imzo tekshiruvi endi `lib/webhooks/signature.ts`da (DRY + test
 * qamrovi uchun) — bu yerda faqat CASME_WEBHOOK_SECRET bilan chaqiriladi.
 */
