import { NextResponse, type NextRequest } from 'next/server';
import { handleTelegramUpdate } from '@/lib/telegram/commands';

/**
 * Telegram Bot API'dan kiruvchi barcha yangilanishlar (update) shu
 * yerga POST qilinadi (`setTelegramWebhook()` orqali ro'yxatdan
 * o'tkazilgan URL).
 *
 * XAVFSIZLIK: `X-Telegram-Bot-Api-Secret-Token` header — Telegram
 * `setWebhook` chaqirilganda berilgan `secret_token`ni HAR BIR
 * so'rovda qaytaradi. Bu header mos kelmasa — so'rov Telegram'dan
 * KELMAGAN deb hisoblanadi va rad etiladi (tasodifiy/qasddan soxta
 * POST so'rovlarining oldini oladi — bu URL public, autentifikatsiyasiz
 * chaqiriladigan bo'lgani uchun MUHIM).
 *
 * Har doim 200 OK qaytaramiz (hatto ichki xato bo'lsa ham) — aks holda
 * Telegram xuddi shu update'ni qayta-qayta yuborishga urinadi (spam).
 * Xatolar konsolga (va kerak bo'lsa audit_logs'ga, logger.ts orqali)
 * yoziladi, lekin Telegram'ga hech qachon 5xx qaytarilmaydi.
 */
export async function POST(request: NextRequest) {
  const secretHeader = request.headers.get('x-telegram-bot-api-secret-token');

  if (!process.env.TELEGRAM_WEBHOOK_SECRET || secretHeader !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    // 401 — bu YAGONA holat, qachonki hali Telegram'ga 200 qaytarish
    // shart EMAS, chunki bu so'rov Telegram'ning o'zidan kelmagan bo'lishi
    // mumkin (demak "qayta yubormaslik" tashvishi ham yo'q).
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = await request.json();
  } catch {
    return NextResponse.json({ ok: true }); // buzilgan JSON — e'tiborsiz, lekin 200
  }

  try {
    const message = update.message;

    // Hozircha faqat oddiy MATNLI xabarlar qo'llab-quvvatlanadi
    // (callback_query — inline tugmalar — keyingi bosqichda).
    // Mijoz telefon raqamini yubordi (kontakt tugmasi)
    const anyMsg = message as any;
    const cq = (update as any).callback_query;
    if (cq?.message?.chat?.id && typeof cq.data === 'string' && cq.data.startsWith('so:')) {
      const { handleShopOrderCallback } = await import('@/lib/shop-orders/server');
      await handleShopOrderCallback({ id: cq.id, data: cq.data, chatId: cq.message.chat.id, messageId: cq.message.message_id });
    } else if (cq?.message?.chat?.id) {
      const { handleCustomerCallback } = await import('@/lib/telegram/customers');
      await handleCustomerCallback({
        id: cq.id,
        data: cq.data,
        chatId: cq.message.chat.id,
        messageId: cq.message.message_id,
        messageText: cq.message.text,
        username: cq.from?.username,
      });
    } else if (anyMsg?.contact && message?.chat?.id) {
      const { handleSignupContact } = await import('@/lib/telegram/signup');
      const done = await handleSignupContact(message.chat.id, anyMsg.contact, anyMsg.from?.id, anyMsg.from?.username);
      if (!done) {
        const { handleContact } = await import('@/lib/telegram/customers');
        await handleContact(message.chat.id, anyMsg.contact, anyMsg.from?.id, anyMsg.from?.username, anyMsg.message_id);
      }
    } else if (message?.text && message.chat?.id) {
      await handleTelegramUpdate({
        chatId: message.chat.id,
        text: message.text,
        username: message.from?.username,
        firstName: message.from?.first_name,
        lastName: message.from?.last_name,
        messageId: (message as any).message_id,
      });
    }
  } catch (err) {
    // Har qanday kutilmagan xato — konsolga yoziladi, lekin Telegram'ga
    // baribir 200 qaytariladi (yuqoridagi izohga qarang).
    console.error('Telegram webhook ichki xatosi:', err);
  }

  return NextResponse.json({ ok: true });
}

/**
 * Telegram webhook faqat POST so'rovlarni yuboradi — GET so'rovlar
 * (masalan brauzerdan URL'ni tekshirib ko'rish) uchun tushunarli javob.
 */
export async function GET() {
  return NextResponse.json(
    { message: 'Bu Telegram webhook endpoint\'i — faqat POST so\'rovlarni qabul qiladi.' },
    { status: 405 }
  );
}

// =====================================================================
// TELEGRAM UPDATE TURI (faqat shu route'da kerak bo'lgan qismi)
// =====================================================================
type TelegramUpdate = {
  update_id: number;
  message?: {
    text?: string;
    chat: { id: number };
    from?: {
      username?: string;
      first_name?: string;
      last_name?: string;
    };
  };
};
