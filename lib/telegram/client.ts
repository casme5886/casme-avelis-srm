import 'server-only';

/**
 * Telegram Bot API bilan to'g'ridan-to'g'ri ishlaydigan QATLAM.
 *
 * ⚠️ SERVER-ONLY: `TELEGRAM_BOT_TOKEN` shu faylda ishlatiladi — hech
 * qachon client komponentga import qilinmasin (`server-only` paketi
 * buni build vaqtida majburlaydi).
 *
 * Bu fayl DB haqida HECH NARSA bilmaydi (telegram_users, telegram_outbox
 * kabi jadvallarga tegmaydi) — sof Telegram HTTP API wrapper. DB bilan
 * integratsiya `notify.ts`/`logger.ts`da.
 */

const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 500;
// Agar Telegram 429 bilan shundan UZOQROQ kutishni so'rasa — darhol
// qayta urinmaymiz (foydalanuvchini bloklab qo'ymaslik uchun), buning
// o'rniga xatoni qaytaramiz — outbox keyinroq alohida retry-cron
// orqali qayta uriniladi (keyingi bosqichda quriladi).
const MAX_INLINE_RATE_LIMIT_WAIT_MS = 10_000;

/**
 * Telegram API'dan qaytgan HAR QANDAY xato shu turga normalizatsiya
 * qilinadi — chaqiruvchi (notify.ts) endi Telegram'ning xom JSON
 * formati bilan emas, izchil, tushunarli struktura bilan ishlaydi.
 */
export class TelegramApiError extends Error {
  constructor(
    /** Telegram `error_code` (masalan 400, 403, 429) yoki tarmoq/timeout xatosi uchun `null` */
    public readonly code: number | null,
    description: string,
    /** Faqat 429 (rate limit) javoblarida — necha soniya kutish kerakligi */
    public readonly retryAfterSeconds?: number,
    /** Qayta urinish MA'NOGA ega bo'lgan xato turimi (5xx, tarmoq) yoki yo'qmi (4xx — masalan "chat topilmadi") */
    public readonly isRetryable: boolean = false
  ) {
    super(description);
    this.name = 'TelegramApiError';
  }
}

export type TelegramResult<T> =
  | { ok: true; result: T }
  | { ok: false; error: TelegramApiError };

function getBotToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error(
      'TELEGRAM_BOT_TOKEN muhit o\'zgaruvchisi o\'rnatilmagan (.env.local yoki Vercel env vars)'
    );
  }
  return token;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Barcha Telegram Bot API chaqiruvlari shu YAGONA funksiya orqali
 * o'tadi — timeout, retry (tarmoq/5xx uchun eksponensial backoff),
 * 429 rate-limit qo'llab-quvvatlash va xato normalizatsiyasi shu
 * yerda, DRY.
 */
export async function callTelegramApi<T>(
  method: string,
  body: Record<string, unknown>,
  attempt = 1
): Promise<TelegramResult<T>> {
  const url = `${TELEGRAM_API_BASE}${getBotToken()}/${method}`;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      DEFAULT_TIMEOUT_MS
    );
  } catch (networkErr) {
    // Tarmoq xatosi yoki timeout (AbortController) — RETRYABLE
    if (attempt < MAX_ATTEMPTS) {
      await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1));
      return callTelegramApi(method, body, attempt + 1);
    }
    const message = networkErr instanceof Error ? networkErr.message : 'Noma\'lum tarmoq xatosi';
    return { ok: false, error: new TelegramApiError(null, message, undefined, true) };
  }

  let payload: {
    ok: boolean;
    result?: T;
    error_code?: number;
    description?: string;
    parameters?: { retry_after?: number };
  };

  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      error: new TelegramApiError(
        response.status,
        'Telegram javobini JSON sifatida o\'qib bo\'lmadi',
        undefined,
        response.status >= 500
      ),
    };
  }

  if (payload.ok) {
    return { ok: true, result: payload.result as T };
  }

  const errorCode = payload.error_code ?? response.status;
  const description = payload.description ?? 'Noma\'lum Telegram API xatosi';
  const retryAfter = payload.parameters?.retry_after;

  // 429 — RATE LIMIT: Telegram aniq "necha soniya kutish kerak"ligini
  // beradi. Agar bu vaqt qisqa bo'lsa — kutib, avtomatik qayta
  // urinamiz. Uzoq bo'lsa — darhol xato qaytarib, tashqi (outbox)
  // qatlamga qoldiramiz (foydalanuvchi so'rovini bloklab qo'ymaslik
  // uchun).
  if (errorCode === 429 && retryAfter !== undefined) {
    if (retryAfter * 1000 <= MAX_INLINE_RATE_LIMIT_WAIT_MS && attempt < MAX_ATTEMPTS) {
      await sleep(retryAfter * 1000);
      return callTelegramApi(method, body, attempt + 1);
    }
    return { ok: false, error: new TelegramApiError(429, description, retryAfter, true) };
  }

  // 5xx — Telegram server tomonidagi vaqtinchalik muammo — RETRYABLE
  if (errorCode >= 500 && attempt < MAX_ATTEMPTS) {
    await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1));
    return callTelegramApi(method, body, attempt + 1);
  }

  // 4xx (400 "chat not found", 403 "bot bloklangan" va h.k.) — qayta
  // urinish FOYDASIZ, chunki muammo so'rovning o'zida (masalan
  // foydalanuvchi botni bloklagan) — darhol final xato
  const isRetryable = errorCode >= 500;
  return { ok: false, error: new TelegramApiError(errorCode, description, retryAfter, isRetryable) };
}

// =====================================================================
// OMMAVIY API
// =====================================================================

export type ParseMode = 'HTML' | 'MarkdownV2';

export type SendMessageOptions = {
  parseMode?: ParseMode;
  disableWebPagePreview?: boolean;
  /** Inline klaviatura va h.k. — bot buyruqlari bosqichida to'liq tiplanadi, hozircha umumiy. */
  replyMarkup?: Record<string, unknown>;
};

export type TelegramMessage = { message_id: number; chat: { id: number } };

/**
 * Yangi xabar yuboradi. Standart holatda HTML parse-mode va
 * havola-preview o'chirilgan (chek/hisobot ko'rinishidagi xabarlar
 * uchun preview keraksiz "shovqin").
 */
export async function sendTelegramMessage(
  chatId: number,
  text: string,
  options: SendMessageOptions = {}
): Promise<TelegramResult<TelegramMessage>> {
  return callTelegramApi<TelegramMessage>('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: options.parseMode ?? 'HTML',
    disable_web_page_preview: options.disableWebPagePreview ?? true,
    ...(options.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
  });
}

/** Mavjud xabar matnini tahrirlaydi (masalan progress-xabarni yangilash uchun). */
export async function editTelegramMessage(
  chatId: number,
  messageId: number,
  text: string,
  options: SendMessageOptions = {}
): Promise<TelegramResult<TelegramMessage | true>> {
  return callTelegramApi<TelegramMessage | true>('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: options.parseMode ?? 'HTML',
    disable_web_page_preview: options.disableWebPagePreview ?? true,
    ...(options.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
  });
}

export async function deleteTelegramMessage(
  chatId: number,
  messageId: number
): Promise<TelegramResult<true>> {
  return callTelegramApi<true>('deleteMessage', { chat_id: chatId, message_id: messageId });
}

export type AnswerCallbackQueryOptions = {
  text?: string;
  showAlert?: boolean;
};

/**
 * Inline tugma bosilganda Telegram'ga "qabul qilindi" signalini
 * yuboradi (aks holda foydalanuvchi tugmasida cheksiz "kutish"
 * animatsiyasi ko'rinadi). Bot buyruqlari/callback handlerlar
 * bosqichida ishlatiladi.
 */
export async function answerCallbackQuery(
  callbackQueryId: string,
  options: AnswerCallbackQueryOptions = {}
): Promise<TelegramResult<true>> {
  return callTelegramApi<true>('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(options.text ? { text: options.text } : {}),
    show_alert: options.showAlert ?? false,
  });
}

/**
 * Webhook o'rnatish uchun — bot deploy qilingandan keyin BIR MARTA
 * qo'lda yoki deploy skriptidan chaqiriladi. `secret_token` — Telegram
 * har bir kiruvchi so'rovda `X-Telegram-Bot-Api-Secret-Token` header
 * orqali qaytaradigan qiymat (webhook route shu bilan tasdiqlaydi).
 */
export async function setTelegramWebhook(
  webhookUrl: string,
  secretToken: string
): Promise<TelegramResult<true>> {
  return callTelegramApi<true>('setWebhook', {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ['message', 'callback_query'],
  });
}
