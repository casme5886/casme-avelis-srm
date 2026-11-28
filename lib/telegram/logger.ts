import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * `telegram_outbox` (020-modul) bilan ishlaydigan yagona qatlam.
 * `notify.ts` HAR BIR yuborish urinishi uchun shu funksiyalarni
 * chaqiradi — DB yozish mantig'i faqat shu yerda, boshqa hech qayerda
 * takrorlanmaydi.
 *
 * Har doim SERVICE-ROLE client qabul qilinadi (chaqiruvchi — notify.ts
 * — buni allaqachon `createAdminClient()` bilan yaratgan bo'ladi;
 * bu fayl clientni o'zi yaratmaydi, faqat undan foydalanadi).
 */

/** Yangi outbox yozuvini "pending" holatida yaratadi — xabar HALI
 * yuborilmagan, lekin urinish qilinganligi allaqachon qayd etilgan. */
export async function createOutboxEntry(
  supabase: SupabaseClient,
  params: {
    chatId: number;
    messageText: string;
    relatedType?: string;
    relatedId?: string;
  }
): Promise<string> {
  const { data, error } = await supabase
    .from('telegram_outbox')
    .insert({
      chat_id: params.chatId,
      message_text: params.messageText,
      related_type: params.relatedType ?? null,
      related_id: params.relatedId ?? null,
      status: 'pending',
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(`Telegram outbox yozuvini yaratib bo'lmadi: ${error.message}`);
  }

  return data.id as string;
}

/** SUCCESS — xabar muvaffaqiyatli yuborildi. */
export async function markOutboxSent(supabase: SupabaseClient, outboxId: string): Promise<void> {
  const { error } = await supabase
    .from('telegram_outbox')
    .update({ status: 'sent', sent_at: new Date().toISOString() })
    .eq('id', outboxId);

  if (error) {
    // Bu — faqat JURNAL yozuvi; asosiy xabar allaqachon yuborilgan
    // (Telegram tomonidan tasdiqlangan), shuning uchun bu yerdagi xato
    // yuborishni "muvaffaqiyatsiz"ga aylantirmasligi kerak — faqat
    // konsolga yozamiz.
    console.error('telegram_outbox "sent" holatiga yangilashda xato:', error.message);
  }
}

/**
 * FAILED — xabar yuborib bo'lmadi. `record_telegram_failure()`
 * SECURITY DEFINER RPC'ni chaqiradi (020-modul) — bu BITTA
 * tranzaksiyada HAM `telegram_outbox`ni "failed" qiladi, HAM
 * `audit_logs`ga yozadi (talab: "xatolar audit/logga yozilsin").
 */
export async function markOutboxFailed(
  supabase: SupabaseClient,
  outboxId: string,
  errorMessage: string
): Promise<void> {
  const { error } = await supabase.rpc('record_telegram_failure', {
    p_outbox_id: outboxId,
    p_error: errorMessage,
  });

  if (error) {
    console.error('telegram_outbox "failed" holatiga yangilashda xato:', error.message);
  }
}

/**
 * RETRY — avval "failed" bo'lgan xabarni qayta yuborishga urinish
 * boshlanganda chaqiriladi (`/api/cron/telegram-retry` tomonidan
 * ishlatiladi). `attempts`ni oshiradi, `last_attempted_at`ni
 * yangilaydi va `audit_logs`ga alohida `telegram_retry` yozuvi
 * qoldiradi — shunday qilib har bir urinish (nafaqat yakuniy natija)
 * kuzatiladi.
 */
export async function markOutboxRetryAttempt(
  supabase: SupabaseClient,
  outboxId: string
): Promise<void> {
  const { data, error: fetchError } = await supabase
    .from('telegram_outbox')
    .select('attempts, chat_id, tenant_id')
    .eq('id', outboxId)
    .single();

  if (fetchError || !data) {
    console.error('telegram_outbox retry uchun o\'qishda xato:', fetchError?.message);
    return;
  }

  const nextAttempt = data.attempts + 1;

  const { error: updateError } = await supabase
    .from('telegram_outbox')
    .update({ attempts: nextAttempt, last_attempted_at: new Date().toISOString() })
    .eq('id', outboxId);

  if (updateError) {
    console.error('telegram_outbox attempts yangilashda xato:', updateError.message);
  }

  const { error: auditError } = await supabase.from('audit_logs').insert({
    table_name: 'telegram_outbox',
    record_id: outboxId,
    action: 'telegram_retry',
    new_data: { chat_id: data.chat_id, attempt: nextAttempt },
    user_id: null, // tizim (cron) harakati — aniq foydalanuvchi yo'q
    tenant_id: (data as any).tenant_id,
  });

  if (auditError) {
    console.error('telegram_retry audit yozishda xato:', auditError.message);
  }
}

/**
 * RETRY MUVAFFAQIYATSIZ bo'lganda ishlatiladi — `markOutboxRetryAttempt()`
 * ALLAQACHON `attempts`ni oshirgan va `telegram_retry` audit yozuvini
 * qoldirgan bo'lgani uchun, bu funksiya FAQAT `last_error`/
 * `last_attempted_at`ni yangilaydi (attempts'ni IKKINCHI marta
 * oshirmaydi — `record_telegram_failure()` RPC'dan farqli o'laroq,
 * u YANGI, birinchi marta muvaffaqiyatsiz bo'lgan urinishlar uchun).
 */
export async function markOutboxRetryFailed(
  supabase: SupabaseClient,
  outboxId: string,
  errorMessage: string
): Promise<void> {
  const { error } = await supabase
    .from('telegram_outbox')
    .update({ last_error: errorMessage, last_attempted_at: new Date().toISOString() })
    .eq('id', outboxId);

  if (error) {
    console.error('telegram_outbox retry-failed yangilashda xato:', error.message);
  }
}
