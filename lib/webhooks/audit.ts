import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Casme/Avelis webhook route'laridagi HAR QANDAY xato (imzo
 * noto'g'ri, JSON buzilgan, SKU topilmadi, RPC xatosi, kutilmagan
 * exception) shu YAGONA funksiya orqali `audit_logs`ga yoziladi —
 * DRY (ikkala route bir xil formatni ishlatadi).
 *
 * Talab bo'yicha saqlanadigan maydonlar: source, error, payload,
 * timestamp, request_id — barchasi `new_data` (jsonb) ichida, chunki
 * `audit_logs` jadvalida bular uchun alohida ustunlar yo'q (mavjud
 * sxemaga TEGILMASDAN, mavjud `jsonb` ustunidan foydalanildi).
 *
 * ⚠️ Bu funksiyaning O'ZI hech qachon throw qilmaydi — audit yozish
 * muvaffaqiyatsiz bo'lsa ham, webhook javobi (asosiy vazifa) TO'XTAB
 * QOLMASLIGI kerak.
 */
export async function logWebhookError(params: {
  source: 'casme' | 'avelis';
  error: string;
  payload?: unknown;
  requestId: string;
}): Promise<void> {
  try {
    const { getWebhookTenantId } = await import('@/lib/tenant/server');
    const supabase = createAdminClient(await getWebhookTenantId());

    await supabase.from('audit_logs').insert({
      table_name: `${params.source}_webhook`,
      record_id: null,
      action: 'webhook_error',
      new_data: {
        source: params.source,
        error: params.error,
        payload: params.payload ?? null,
        timestamp: new Date().toISOString(),
        request_id: params.requestId,
      },
      user_id: null, // tizim (tashqi webhook) — aniq foydalanuvchi yo'q
    });
  } catch (err) {
    console.error(`[${params.source}-webhook] audit-log yozishda xato:`, err);
  }
}

/**
 * Har bir so'rov uchun noyob identifikator — Vercel'ning o'zi
 * beradigan `x-vercel-id` header'i bo'lsa shundan, aks holda
 * (mahalliy/boshqa hosting) tasodifiy UUID generatsiya qilinadi.
 * Bu ID audit yozuviga qo'shiladi — Vercel loglari bilan
 * korrelyatsiya qilish uchun.
 */
export function getRequestId(request: Request): string {
  return request.headers.get('x-vercel-id') ?? crypto.randomUUID();
}
