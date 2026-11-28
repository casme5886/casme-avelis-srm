import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendTelegramMessage } from './client';
import { createOutboxEntry, markOutboxSent, markOutboxFailed } from './logger';
import type { UserRole } from '@/lib/auth/get-current-user';

/**
 * Yuqori darajadagi Telegram bildirishnoma qatlami — 6 hodisaning
 * (yangi order, kam qoldiq, muddat, smena, kunlik hisobot, qarz)
 * BARCHASI shu 4 funksiyadan foydalanadi.
 *
 * ⚠️ SERVICE-ROLE CLIENT ATAYLAB: bu qatlam webhook/cron/Server Action
 * ichidan — TURLI XIL kontekstlardan (ba'zan foydalanuvchi sessiyasiz)
 * chaqiriladi, va `telegram_outbox`ga yozish uchun HECH QANDAY client
 * INSERT policy YO'Q (020-modul, ataylab — faqat tizim yozadi). Demak
 * bu — createEmployeeAction/resetEmployeePasswordAction bilan bir xil
 * "ongli chetlanish" toifasi: RLS'ni aylanib o'tish emas, balki bu
 * qatlamning o'zi "tizim" ekanligini aks ettiradi.
 */

export type NotifyOptions = {
  /** telegram_outbox.related_type — masalan 'new_order', 'low_stock' */
  relatedType?: string;
  /** telegram_outbox.related_id — tegishli order/mahsulot/smena ID'si */
  relatedId?: string;
  /** Qaysi mijoz xodimlariga (berilmasa — joriy foydalanuvchining mijozi) */
  tenantId?: string | null;
};

export type NotifyResult = {
  totalRecipients: number;
  sent: number;
  failed: number;
};

const EMPTY_RESULT: NotifyResult = { totalRecipients: 0, sent: 0, failed: 0 };

/**
 * Berilgan chat_id ro'yxatiga xabarni KETMA-KET yuboradi (parallel
 * emas) — Telegram'ning global (~30 xabar/soniya) va bitta chat uchun
 * urinish cheklovlarini hurmat qilish uchun. Qabul qiluvchilar soni
 * odatda kichik (bir necha admin/menejer), shuning uchun ketma-ketlik
 * amaliy tezlikka sezilarli ta'sir qilmaydi.
 */
async function sendToChatIds(
  chatIds: number[],
  message: string,
  options: NotifyOptions
): Promise<NotifyResult> {
  const supabase = createAdminClient(options.tenantId);
  let sent = 0;
  let failed = 0;

  for (const chatId of chatIds) {
    const outboxId = await createOutboxEntry(supabase, {
      chatId,
      messageText: message,
      relatedType: options.relatedType,
      relatedId: options.relatedId,
    });

    const result = await sendTelegramMessage(chatId, message);

    if (result.ok) {
      await markOutboxSent(supabase, outboxId);
      sent++;
    } else {
      const errorLabel = `[${result.error.code ?? 'network'}] ${result.error.message}`;
      await markOutboxFailed(supabase, outboxId, errorLabel);
      failed++;
    }
  }

  return { totalRecipients: chatIds.length, sent, failed };
}

/**
 * Berilgan rollardagi FAOL xodimlarning FAOL Telegram chat_id'larini
 * oladi (`telegram_users` — bitta xodimda bitta faol chat, 020-modul
 * partial unique index orqali kafolatlangan).
 */
async function resolveTenantId(explicit?: string | null): Promise<string | null> {
  if (explicit) return explicit;
  try {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    return (await getCurrentUser())?.tenantId ?? null;
  } catch {
    return null;
  }
}

async function getChatIdsForRoles(roles: UserRole[], tenantId: string): Promise<number[]> {
  const supabase = createAdminClient(tenantId);

  const { data, error } = await supabase
    .from('telegram_users')
    .select('chat_id, profiles!inner(role, is_active, tenant_id)')
    .eq('is_active', true)
    .eq('profiles.is_active', true)
    .eq('profiles.tenant_id', tenantId)
    .in('profiles.role', roles);

  if (error) {
    throw new Error(`Telegram qabul qiluvchilarni olishda xato: ${error.message}`);
  }

  return (data ?? []).map((row: any) => row.chat_id as number);
}

/**
 * Berilgan rol(lar)dagi barcha bog'langan xodimlarga xabar yuboradi.
 * `notifyAdmins`/`notifyManagers` — shu funksiyaning qisqartmalari.
 */
export async function notifyRoles(
  roles: UserRole[],
  message: string,
  options: NotifyOptions = {}
): Promise<NotifyResult> {
  // Mijoz aniqlanmasa — hech kimga yubormaymiz (boshqa mijozga xabar ketmasin).
  const tenantId = await resolveTenantId(options.tenantId);
  if (!tenantId) return EMPTY_RESULT;
  const chatIds = await getChatIdsForRoles(roles, tenantId);
  if (chatIds.length === 0) return EMPTY_RESULT;
  return sendToChatIds(chatIds, message, { ...options, tenantId });
}

export async function notifyAdmins(
  message: string,
  options: NotifyOptions = {}
): Promise<NotifyResult> {
  return notifyRoles(['admin'], message, options);
}

export async function notifyManagers(
  message: string,
  options: NotifyOptions = {}
): Promise<NotifyResult> {
  return notifyRoles(['menejer'], message, options);
}

/**
 * Bitta aniq xodimga xabar yuboradi (masalan kelajakda "sizga
 * biriktirilgan smena" kabi shaxsiy bildirishnomalar uchun). Agar
 * xodim Telegram'ga bog'lanmagan bo'lsa — jim ravishda 0 natija
 * qaytaradi (xato tashlamaydi, chunki "bog'lanmagan" — kutilgan holat).
 */
export async function notifyEmployee(
  employeeId: string,
  message: string,
  options: NotifyOptions = {}
): Promise<NotifyResult> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from('telegram_users')
    .select('chat_id')
    .eq('employee_id', employeeId)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    throw new Error(`Xodimning Telegram chat'ini olishda xato: ${error.message}`);
  }
  if (!data) return EMPTY_RESULT;

  return sendToChatIds([data.chat_id], message, options);
}

/**
 * ✅ ASOSIY BIZNES OQIMINI HIMOYALASH: `notifyAdmins`/`notifyManagers`/
 * `notifyRoles`/`notifyEmployee` — HAR BIR alohida qabul qiluvchiga
 * yuborish xatosini o'zi ichida ushlaydi (`telegram_outbox`+
 * `audit_logs`ga yozadi, `notify.ts`dagi `sendToChatIds()`ga qarang).
 *
 * LEKIN bu funksiyalarning O'ZI ham throw qilishi mumkin (masalan
 * `telegram_users` so'rovi tarmoq/DB darajasida muvaffaqiyatsiz
 * bo'lsa) — bunday holatda ham webhook/Server Action/cron ASOSIY
 * vazifasi (order yaratish, smena yopish, hisobot yuborish) TO'XTAB
 * QOLMASLIGI kerak. Shu sabab HAR BIR chaqiruv joyi bu funksiyaga
 * o'rab olingan holda ishlatiladi:
 *
 *   await safeNotify(() => notifyAdmins(message));
 *
 * Xato konsolga yoziladi (Vercel/Supabase loglarida ko'rinadi), lekin
 * hech qachon yuqoriga otilmaydi.
 */
export async function safeNotify(notifyCall: () => Promise<NotifyResult>): Promise<void> {
  try {
    await notifyCall();
  } catch (err) {
    console.error(
      'Telegram bildirishnoma yuborishda kutilmagan xato (asosiy jarayon davom etmoqda):',
      err instanceof Error ? err.message : err
    );
  }
}
