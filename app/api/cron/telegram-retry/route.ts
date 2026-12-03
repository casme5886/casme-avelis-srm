import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendTelegramMessage } from '@/lib/telegram/client';
import { markOutboxSent, markOutboxRetryAttempt, markOutboxRetryFailed } from '@/lib/telegram/logger';

/**
 * `telegram_outbox`dagi "failed" yozuvlarni qayta uradi.
 *
 * ✅ EKSPONENSIAL BACKOFF: har bir urinishdan keyin kutish vaqti
 * ikki baravar oshadi (2, 4, 8, 16... daqiqa) — Telegram API'ni yoki
 * bizning tizimni "spam" qilmaslik uchun.
 *
 * ✅ MAKSIMAL URINISH SONI: `MAX_RETRIES`dan ko'p urinilgan yozuvlar
 * butunlay tashlab qo'yiladi (abadiy qayta urinilmaydi — bu ham
 * resurs isrofini oldini oladi).
 *
 * ✅ AUDIT: har bir urinish (`markOutboxRetryAttempt`) va yakuniy
 * natija (`markOutboxSent`/`markOutboxRetryFailed`) — barchasi
 * `telegram_outbox` + `audit_logs`ga yoziladi (mavjud logger.ts
 * funksiyalari orqali — yangi biznes logika yozilmagan).
 */
const MAX_RETRIES = 5;
const BASE_BACKOFF_MINUTES = 2;

function requiredBackoffMs(attempts: number): number {
  return BASE_BACKOFF_MINUTES * 2 ** attempts * 60 * 1000;
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: candidates, error } = await supabase
    .from('telegram_outbox')
    .select('id, chat_id, message_text, attempts, last_attempted_at, tenant_id')
    .eq('status', 'failed')
    .lt('attempts', MAX_RETRIES)
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let retried = 0;
  let succeeded = 0;
  let skippedBackoff = 0;
  let exhausted = 0;

  const now = Date.now();

  for (const item of candidates ?? []) {
    // ✅ EKSPONENSIAL BACKOFF tekshiruvi
    const lastAttempt = item.last_attempted_at ? new Date(item.last_attempted_at).getTime() : 0;
    const requiredWait = requiredBackoffMs(item.attempts);
    if (now - lastAttempt < requiredWait) {
      skippedBackoff++;
      continue;
    }

    await markOutboxRetryAttempt(supabase, item.id);
    retried++;

    const result = await sendTelegramMessage(item.chat_id, item.message_text);

    if (result.ok) {
      await markOutboxSent(supabase, item.id);
      succeeded++;
    } else {
      const errorLabel = `[${result.error.code ?? 'network'}] ${result.error.message}`;
      await markOutboxRetryFailed(supabase, item.id, errorLabel);

      // ✅ MAKSIMAL URINISH SONI — agar shu urinish MAX_RETRIES'ga
      // yetkazgan bo'lsa, audit_logs'ga alohida "abadiy muvaffaqiyat-
      // sizlik" belgisi qoldiramiz (keyingi cron endi bu yozuvni
      // tanlamaydi, chunki `attempts < MAX_RETRIES` filtridan chiqadi).
      if (item.attempts + 1 >= MAX_RETRIES) {
        exhausted++;
        await supabase.from('audit_logs').insert({
          table_name: 'telegram_outbox',
          record_id: item.id,
          action: 'telegram_retry_exhausted',
          new_data: { chat_id: item.chat_id, totalAttempts: item.attempts + 1 },
          user_id: null,
          tenant_id: item.tenant_id,
        });
      }
    }
  }

  return NextResponse.json({
    success: true,
    candidates: candidates?.length ?? 0,
    retried,
    succeeded,
    skippedBackoff,
    exhausted,
    checkedAt: new Date().toISOString(),
  });
}
