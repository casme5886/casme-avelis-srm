import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { callTelegramApi, sendTelegramMessage, answerCallbackQuery, editTelegramMessage } from './client';
import { appUrl as baseAppUrl } from '@/lib/config/app-url';

// =====================================================================
// MIJOZLAR UCHUN BOT: do'konda ro'yxatga olingan xaridor telefon
// raqamini ulaydi va bonus, xaridlar, qarzni ko'radi; har xariddan
// keyin chek oladi. Bitta bot — barcha Merko do'konlari uchun.
// =====================================================================

export const BTN_BONUS = '🎁 Bonuslarim';
export const BTN_PURCHASES = '🧾 Xaridlarim';
export const BTN_DEBT = '💳 Qarzim';
export const BTN_QR = '🔳 QR kodim';
export type Lang = 'uz' | 'ru';
const L = (lang: string | null | undefined): Lang => (lang === 'ru' ? 'ru' : 'uz');

const TX = {
  uz: {
    contact: '📱 Raqamni yuborish',
    male: '👨 Erkak',
    female: '👩 Ayol',
    skip: "⏭ O'tkazib yuborish",
    back: '⬅️ Orqaga',
    months: ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'],
    birth: "<b>4/4.</b> Tug'ilgan sanangiz (ixtiyoriy) — tug'ilgan kuningizda do'konlar sovg'a bonus berishi mumkin 🎂",
    dec: "Tug'ilgan yilingiz qaysi oraliqda?",
    year: 'Yilni tanlang:',
    month: (y: string) => `${y} — oyni tanlang:`,
    day: (m: string, y: number) => `${m} ${y} — kunni tanlang:`,
    welcome: '📱 Telefon raqamingizni yuboring — pastdagi tugmani bosing yoki raqamni yozing:',
    phoneOk: '✅ Raqam qabul qilindi.',
    formMsg: "Endi ro'yxatdan o'tishni yakunlang — ism, jins va tug'ilgan sanani kiriting 👇",
    formBtn: "📝 Ro'yxatdan o'tish",
    badPhone: "Raqam noto'g'ri ko'rinadi. Pastdagi tugmani bosing yoki raqamni shunday yozing: <b>90 123 45 67</b>",
    name: '<b>2/4.</b> Ismingizni yozing (familiya shart emas):',
    ownPhone: "Iltimos, aynan o'zingizning raqamingizni yuboring.",
    phoneUpdated: '✅ Raqamingiz yangilandi.',
    badName: "Iltimos, ismingizni to'g'ri yozing (masalan: Dilnoza):",
    gender: '<b>3/4.</b> Jinsingizni tanlang:',
    pickBtn: 'Yuqoridagi tugmalardan birini tanlang:',
    pickDate: 'Sanani yuqoridagi tugmalardan tanlang 👇\n\n',
    done: "✅ Ro'yxatdan o'tdingiz!",
    already: (n: number) => `\n\nSiz allaqachon ${n} ta do'kon mijozisiz — bonus va xaridlaringiz shu yerda.`,
    qrTitle: '🔳 <b>Sizning Merko QR kodingiz</b>',
    qrBody:
      "Merko tizimidan foydalanuvchi istalgan do'konda xarid qilganingizda kassirga shu QR kodni ko'rsating — sizni mijozlar ro'yxatiga bir zumda qo'shadi, bonuslar va cheklaringiz shu botga keladi.",
    kbBonus: '🎁 Bonuslarim va xaridlarim',
    kbRefresh: '🔄 Botni yangilash',
    kbOrders: '🛒 Buyurtmalarim',
    menu: 'Bonuslarim',
  },
  ru: {
    contact: '📱 Отправить номер',
    male: '👨 Мужской',
    female: '👩 Женский',
    skip: '⏭ Пропустить',
    back: '⬅️ Назад',
    months: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
    birth: '<b>4/4.</b> Дата рождения (необязательно) — в день рождения магазины могут подарить бонус 🎂',
    dec: 'В каком промежутке ваш год рождения?',
    year: 'Выберите год:',
    month: (y: string) => `${y} — выберите месяц:`,
    day: (m: string, y: number) => `${m} ${y} — выберите день:`,
    welcome: '📱 Отправьте номер телефона — нажмите кнопку ниже или напишите номер:',
    phoneOk: '✅ Номер принят.',
    formMsg: 'Теперь завершите регистрацию — укажите имя, пол и дату рождения 👇',
    formBtn: '📝 Регистрация',
    badPhone: 'Номер выглядит неверно. Нажмите кнопку ниже или напишите так: <b>90 123 45 67</b>',
    name: '<b>2/4.</b> Напишите ваше имя (фамилия не обязательна):',
    ownPhone: 'Пожалуйста, отправьте именно свой номер.',
    phoneUpdated: '✅ Номер обновлён.',
    badName: 'Пожалуйста, напишите имя правильно (например: Дилноза):',
    gender: '<b>3/4.</b> Выберите пол:',
    pickBtn: 'Выберите одну из кнопок выше:',
    pickDate: 'Выберите дату кнопками выше 👇\n\n',
    done: '✅ Вы зарегистрированы!',
    already: (n: number) => `\n\nВы уже клиент ${n} магазин(а/ов) — бонусы и покупки здесь.`,
    qrTitle: '🔳 <b>Ваш QR-код Merko</b>',
    qrBody:
      'Покажите этот QR-код кассиру при покупке в любом магазине на Merko — вас сразу добавят в клиенты, а бонусы и чеки будут приходить в этот бот.',
    kbBonus: '🎁 Мои бонусы и покупки',
    kbRefresh: '🔄 Обновить бота',
    kbOrders: '🛒 Мои заказы',
    menu: 'Бонусы',
  },
} as const;

const LANG_TEXT = 'Пожалуйста, выберите язык 👇\nIltimos, tilni tanlang 👇';
const LANG_KB = {
  inline_keyboard: [[{ text: '🇷🇺 Русский', callback_data: 'lg:ru' }, { text: "🇺🇿 O'zbekcha", callback_data: 'lg:uz' }]],
};
const BTN_MALE = TX.uz.male;
const BTN_FEMALE = TX.uz.female;
const genderKb = (l: Lang) => ({
  inline_keyboard: [[{ text: TX[l].male, callback_data: 'cg:erkak' }, { text: TX[l].female, callback_data: 'cg:ayol' }]],
});

type Btn = { text: string; callback_data: string };
const chunk = (a: Btn[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** Sana tanlash tugmalari: o'n yillik → yil → oy → kun. */
function birthKeyboard(level: 'dec' | 'year' | 'month' | 'day', v: string | undefined, l: Lang) {
  const t = TX[l];
  const now = new Date().getFullYear();
  let rows: Btn[][] = [];
  let hint = '';
  if (level === 'dec') {
    hint = t.dec;
    const decs: Btn[] = [];
    for (let d = 1950; d <= now - 10; d += 10) decs.push({ text: `${d}–${Math.min(d + 9, now)}`, callback_data: `bd:y:${d}` });
    rows = chunk(decs.reverse(), 2);
  } else if (level === 'year') {
    const d = +v!;
    hint = t.year;
    const ys: Btn[] = [];
    for (let y = d; y <= Math.min(d + 9, now); y++) ys.push({ text: String(y), callback_data: `bd:m:${y}` });
    rows = [...chunk(ys, 5), [{ text: t.back, callback_data: 'bd:dec' }]];
  } else if (level === 'month') {
    hint = t.month(v!);
    const ms = t.months.map((m, i) => ({ text: m, callback_data: `bd:d:${v}-${String(i + 1).padStart(2, '0')}` }));
    rows = [...chunk(ms, 4), [{ text: t.back, callback_data: `bd:y:${Math.floor(+v! / 10) * 10}` }]];
  } else {
    const [y, m] = v!.split('-').map(Number);
    hint = t.day(t.months[m - 1], y);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ds = Array.from({ length: days }, (_, i) => ({ text: String(i + 1), callback_data: `bd:ok:${v}-${String(i + 1).padStart(2, '0')}` }));
    rows = [...chunk(ds, 7), [{ text: t.back, callback_data: `bd:m:${y}` }]];
  }
  return { text: `${t.birth}\n\n${hint}`, markup: { inline_keyboard: [...rows, [{ text: t.skip, callback_data: 'cb:skip' }]] } };
}

/** QR ichidagi matn: do'kon skaneri shu prefiksni taniydi. */
export const CUSTOMER_QR_PREFIX = 'MERKO-C:';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

function appUrl() {
  return baseAppUrl();
}

/** Xabar ostidagi yagona tugma — mijoz kabinetini (Mini App) ochadi. */
export function customerKeyboard(lang?: string | null, withOrders = false) {
  const t = TX[L(lang)];
  return {
    inline_keyboard: [
      ...(withOrders ? [[{ text: t.kbOrders, web_app: { url: `${appUrl()}/c/orders` } }]] : []),
      [{ text: t.kbBonus, style: 'primary', web_app: { url: `${appUrl()}/c` } }],
      [{ text: t.kbRefresh, callback_data: 'cm:refresh' }],
    ],
  };
}

const MENU_BY_CB: Record<string, string> = { 'cm:bonus': BTN_BONUS, 'cm:buy': BTN_PURCHASES, 'cm:debt': BTN_DEBT, 'cm:qr': BTN_QR };

/** Pastdagi "menu" tugmasi — Mini App (mijoz kabineti yoki xodim uchun SRM). */
export async function setMenuButton(chatId: number, text: string, url: string) {
  await callTelegramApi('setChatMenuButton', {
    chat_id: chatId,
    menu_button: { type: 'web_app', text, web_app: { url } },
  });
}

/** Raqamni +998XXXXXXXXX ko'rinishiga keltiradi; noto'g'ri bo'lsa null. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  if (d.length === 9) return '+998' + d;
  if (d.length >= 10 && d.length <= 15) return '+' + d;
  return null;
}

/** Bazadagi turli yozilishlarni (+998…, 998…, 90…) solishtirish uchun oxirgi 9 raqam. */
export function phoneTail(phone: string) {
  return phone.replace(/\D/g, '').slice(-9);
}

type TgProfile = {
  chat_id: number;
  phone: string | null;
  full_name: string | null;
  gender: string | null;
  birth_date: string | null;
  step: string;
  qr_token: string | null;
  last_msg_ids?: number[] | null;
  lang?: string | null;
};

async function getProfile(chatId: number): Promise<TgProfile | null> {
  const { data } = await createAdminClient().from('tg_profiles').select('*').eq('chat_id', chatId).maybeSingle();
  return (data as TgProfile) ?? null;
}

async function saveProfile(chatId: number, patch: Partial<TgProfile> & { username?: string | null }) {
  await createAdminClient()
    .from('tg_profiles')
    .upsert({ chat_id: chatId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'chat_id' });
}

function newToken() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

/** QR rasm (PNG) — Mini App va bot uchun. */
export async function customerQrPng(token: string): Promise<Buffer> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toBuffer(CUSTOMER_QR_PREFIX + token, { width: 600, margin: 2, color: { dark: '#1C1C1E', light: '#FFFFFF' } });
}

export async function customerQrDataUrl(token: string): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toDataURL(CUSTOMER_QR_PREFIX + token, { width: 600, margin: 2 });
}

async function sendPhoto(chatId: number, png: Buffer, caption: string, replyMarkup?: unknown) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
  form.append('photo', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'merko-qr.png');
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: form });
    const j = (await r.json().catch(() => null)) as any;
    return (j?.result?.message_id as number | undefined) ?? null;
  } catch (e) {
    console.error('[telegram sendPhoto]', e instanceof Error ? e.message : e);
    return null;
  }
}

async function deleteMessages(chatId: number, ids: number[]) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const clean = ids.filter((x) => Number.isFinite(x) && x > 0);
  if (!token || !clean.length) return;
  try {
    // Telegram 48 soatdan eski xabarlarni o'chirmaydi — xato e'tiborsiz qoldiriladi.
    await fetch(`https://api.telegram.org/bot${token}/deleteMessages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, message_ids: clean.slice(0, 100) }),
    });
  } catch {}
}

/** Ro'yxatdan o'tish xabarlarini eslab qoladi — QR kelganda hammasi o'chiriladi. */
async function track(chatId: number, ...ids: (number | null | undefined)[]) {
  const add = ids.filter((x): x is number => typeof x === 'number' && x > 0);
  if (!add.length) return;
  const p = await getProfile(chatId);
  const cur = (p?.last_msg_ids ?? []).map(Number);
  await saveProfile(chatId, { last_msg_ids: [...cur, ...add].slice(-60) });
}

/** Xabar yuboradi va uni "o'chiriladiganlar" ro'yxatiga qo'shadi. */
async function sendT(chatId: number, text: string, opts?: Parameters<typeof sendTelegramMessage>[2]) {
  const r = await sendTelegramMessage(chatId, text, opts);
  if (r.ok) await track(chatId, (r.result as any)?.message_id);
  return r;
}

/**
 * QR xabarini yuboradi. Avvalgi QR (va avvalgi /start) xabarlari o'chiriladi —
 * chatda doim faqat eng yangi QR qoladi.
 */
async function sendMyQr(chatId: number, p: TgProfile, startMsgId?: number | null, header?: string) {
  let token = p.qr_token;
  if (!token) {
    token = newToken();
    await saveProfile(chatId, { qr_token: token });
  }
  const prev = (await getProfile(chatId))?.last_msg_ids ?? p.last_msg_ids ?? [];
  if (prev.length) await deleteMessages(chatId, prev.map(Number));
  const t = TX[L(p.lang)];
  // Faol bot buyurtmasi bo'lsa — QR ostidagi matn o'rnida buyurtma ma'lumoti
  const { activeOrdersText } = await import('@/lib/shop-orders/server');
  const ordersText = await activeOrdersText(chatId).catch(() => '');
  const qrId = await sendPhoto(
    chatId,
    await customerQrPng(token),
    `${header ? header + '\n\n' : ''}${t.qrTitle}\n\n${p.full_name ?? ''} · ${p.phone ?? ''}\n\n${ordersText || t.qrBody}`.slice(0, 1024),
    customerKeyboard(p.lang, !!ordersText)
  );
  const keep = [startMsgId, qrId].filter((x): x is number => typeof x === 'number');
  await saveProfile(chatId, { last_msg_ids: keep });
}

/** Raqam bo'yicha barcha do'konlardagi mavjud mijozlarni shu chatga bog'laydi. */
async function linkExistingByPhone(chatId: number, phone: string, username?: string | null) {
  const db = createAdminClient();
  const { data: customers } = await db
    .from('customers')
    .select('id, tenant_id')
    .like('phone', `%${phoneTail(phone)}`)
    .is('deleted_at', null);
  for (const c of (customers ?? []) as { id: string; tenant_id: string }[]) {
    await db
      .from('customer_telegram')
      .upsert({ tenant_id: c.tenant_id, customer_id: c.id, chat_id: chatId, username: username ?? null }, { onConflict: 'customer_id,chat_id' });
  }
  return (customers ?? []).length;
}

function askPhone(chatId: number, lang: string | null | undefined, again = false) {
  const t = TX[L(lang)];
  return sendT(chatId, again ? t.badPhone : t.welcome, {
    replyMarkup: { keyboard: [[{ text: t.contact, request_contact: true, style: 'primary' }]], resize_keyboard: true, one_time_keyboard: true },
  });
}

/** /start (havolasiz) — xodim bo'lmagan foydalanuvchi uchun. Yangi mijozdan avval til so'raladi. */
export async function startCustomerFlow(chatId: number, startMsgId?: number | null) {
  const p = await getProfile(chatId);
  if (p && p.step === 'done') {
    await saveProfile(chatId, { kb_v2: true } as any);
    await setMenuButton(chatId, TX[L(p.lang)].menu, `${appUrl()}/c`);
    await sendMyQr(chatId, p, startMsgId);
    return;
  }
  // Chala qolgan avvalgi ro'yxatdan o'tish xabarlari tozalanadi.
  const old = (p?.last_msg_ids ?? []).map(Number);
  if (old.length) await deleteMessages(chatId, old);
  await saveProfile(chatId, { step: 'lang', last_msg_ids: startMsgId ? [startMsgId] : [] });
  await sendT(chatId, LANG_TEXT, { replyMarkup: LANG_KB });
}

async function acceptPhone(chatId: number, phone: string, username?: string | null) {
  await saveProfile(chatId, { phone, step: 'form', username: username ?? null });
  const p = await getProfile(chatId);
  // Raqam biror do'konda mijoz sifatida bor bo'lsa — forma so'ralmaydi:
  // ism/jins/tug'ilgan sana do'kondagi ma'lumotdan olinadi va darhol ro'yxatdan o'tadi.
  try {
    const { data: known } = await createAdminClient()
      .from('customers')
      .select('full_name, gender, birth_date, created_at')
      .like('phone', `%${phoneTail(phone)}`)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(5);
    const rows = (known ?? []) as { full_name: string | null; gender: 'erkak' | 'ayol' | null; birth_date: string | null }[];
    const name = rows.map((r) => (r.full_name ?? '').trim()).find((n) => n.length >= 2 && !/\d{3,}/.test(n));
    if (p && rows.length && name) {
      const gender = rows.find((r) => r.gender)?.gender ?? null;
      const birth = rows.find((r) => r.birth_date)?.birth_date ?? null;
      await saveProfile(chatId, { full_name: name, gender });
      await sendT(chatId, TX[L(p.lang)].phoneOk, { replyMarkup: { remove_keyboard: true } });
      await finishRegistration(chatId, { ...p, phone, full_name: name, gender }, birth, username);
      return;
    }
  } catch (e) {
    console.error('[bot auto-register]', e instanceof Error ? e.message : e);
  }
  const t = TX[L(p?.lang)];
  await sendT(chatId, t.phoneOk, { replyMarkup: { remove_keyboard: true } });
  await setMenuButton(chatId, t.menu, `${appUrl()}/c`);
  await sendFormButton(chatId, p?.lang);
}

/** Ro'yxatdan o'tishning qolgan qismi (ism, jins, sana) — Mini App'da. */
function sendFormButton(chatId: number, lang: string | null | undefined) {
  const t = TX[L(lang)];
  return sendT(chatId, t.formMsg, {
    replyMarkup: { inline_keyboard: [[{ text: t.formBtn, style: 'primary', web_app: { url: `${appUrl()}/c` } }]] },
  });
}

/** Mini App'dagi ro'yxatdan o'tish formasi yuborilganda. */
export async function completeRegistrationFromApp(
  chatId: number,
  input: { name: string; gender: 'erkak' | 'ayol' | null; birth: string | null },
  username?: string | null
): Promise<{ ok: true } | { error: string }> {
  const p = await getProfile(chatId);
  if (!p?.phone) return { error: 'phone' };
  if (p.step === 'done') return { ok: true };
  const name = (input.name ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 80 || /\d{3,}/.test(name)) return { error: 'name' };
  let birth: string | null = null;
  if (input.birth) {
    const d = new Date(input.birth + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.birth) || isNaN(+d) || d.getUTCFullYear() < 1920 || d >= new Date()) return { error: 'birth' };
    birth = input.birth;
  }
  const gender = input.gender === 'ayol' || input.gender === 'erkak' ? input.gender : null;
  await saveProfile(chatId, { full_name: name, gender });
  await finishRegistration(chatId, { ...p, full_name: name, gender }, birth, username);
  return { ok: true };
}

/** Kontakt tugmasi bosilganda. */
export async function handleContact(chatId: number, contact: { phone_number: string; user_id?: number }, fromId?: number, username?: string, messageId?: number) {
  const p = await getProfile(chatId);
  if (p && p.step !== 'done') await track(chatId, messageId);
  const t = TX[L(p?.lang)];
  if (!contact.user_id || contact.user_id !== fromId) {
    await sendT(chatId, t.ownPhone);
    return;
  }
  const phone = normalizePhone(contact.phone_number);
  if (!phone) return askPhone(chatId, p?.lang, true);
  if (p?.step === 'done') {
    await saveProfile(chatId, { phone });
    await linkExistingByPhone(chatId, phone, username);
    await sendTelegramMessage(chatId, t.phoneUpdated, { replyMarkup: customerKeyboard(p.lang) });
    return;
  }
  await acceptPhone(chatId, phone, username);
}

/**
 * Ro'yxatdan o'tish bosqichlaridagi matnli javoblar. true — xabar shu
 * yerda qayta ishlandi (buyruqlarga uzatilmaydi).
 */
export async function handleCustomerText(chatId: number, text: string, username?: string, messageId?: number): Promise<boolean> {
  if (text.startsWith('/')) return false;
  const p = await getProfile(chatId);
  if (!p || p.step === 'done') return false;
  const t = TX[L(p.lang)];
  await track(chatId, messageId);

  if (p.step === 'lang') {
    await sendT(chatId, LANG_TEXT, { replyMarkup: LANG_KB });
    return true;
  }
  if (p.step === 'form') {
    await sendFormButton(chatId, p.lang);
    return true;
  }

  if (p.step === 'phone') {
    const phone = normalizePhone(text);
    if (!phone) {
      await askPhone(chatId, p.lang, true);
      return true;
    }
    await acceptPhone(chatId, phone, username);
    return true;
  }

  if (p.step === 'name') {
    const name = text.replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 80 || /\d{3,}/.test(name)) {
      await sendT(chatId, t.badName);
      return true;
    }
    await saveProfile(chatId, { full_name: name, step: 'gender' });
    await sendT(chatId, t.gender, { replyMarkup: genderKb(L(p.lang)) });
    return true;
  }

  if (p.step === 'gender') {
    const g = text === BTN_MALE || text === TX.ru.male ? 'erkak' : text === BTN_FEMALE || text === TX.ru.female ? 'ayol' : null;
    if (!g) await sendT(chatId, t.pickBtn, { replyMarkup: genderKb(L(p.lang)) });
    else await applyGender(chatId, g, p.lang);
    return true;
  }

  if (p.step === 'birth') {
    if (text === TX.uz.skip || text === TX.ru.skip) {
      await finishRegistration(chatId, p, null, username);
      return true;
    }
    const m = text.trim().match(/^(\d{1,2})[./\-\s](\d{1,2})[./\-\s](\d{4})$/);
    const d = m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
    const ok = d && d.getUTCDate() === +m![1] && +m![3] >= 1920 && d < new Date();
    if (!ok) {
      const kb = birthKeyboard('dec', undefined, L(p.lang));
      await sendT(chatId, t.pickDate + kb.text, { replyMarkup: kb.markup });
      return true;
    }
    await finishRegistration(chatId, p, d!.toISOString().slice(0, 10), username);
    return true;
  }
  return false;
}

async function applyGender(chatId: number, g: 'erkak' | 'ayol', lang?: string | null) {
  await saveProfile(chatId, { gender: g, step: 'birth' });
  const kb = birthKeyboard('dec', undefined, L(lang));
  await sendT(chatId, kb.text, { replyMarkup: kb.markup });
}

async function finishRegistration(chatId: number, p: TgProfile, birth: string | null, username?: string | null) {
  const token = p.qr_token ?? newToken();
  await saveProfile(chatId, { birth_date: birth, step: 'done', qr_token: token, kb_v2: true } as any);
  const linked = p.phone ? await linkExistingByPhone(chatId, p.phone, username) : 0;
  const t = TX[L(p.lang)];
  await setMenuButton(chatId, t.menu, `${appUrl()}/c`);
  // Ro'yxatdan o'tish xabarlari o'chiriladi; chatda faqat QR (tabrik bilan) qoladi.
  await sendMyQr(chatId, { ...p, birth_date: birth, step: 'done', qr_token: token }, null, `<b>${t.done}</b>${linked ? t.already(linked) : ''}`);
  // Do'kon sahifasidan savat bilan kelgan bo'lsa — rasmiylashtirish tugmasi
  const pending = (await getProfile(chatId) as any)?.pending_cart as string | null | undefined;
  if (pending) {
    const { sendStoreCartButton } = await import('@/lib/store-page/cart-handoff');
    await sendStoreCartButton(chatId, pending).catch(() => {});
  }
}

/** Xabar ostidagi (inline) tugmalar: jins tanlash va sanani o'tkazib yuborish. */
export async function handleCustomerCallback(q: { id: string; data?: string; chatId: number; messageId?: number; messageText?: string; username?: string }) {
  if (q.data === 'lg:uz' || q.data === 'lg:ru') {
    await answerCallbackQuery(q.id);
    const lang: Lang = q.data === 'lg:ru' ? 'ru' : 'uz';
    const cur = await getProfile(q.chatId);
    if (q.messageId) await editTelegramMessage(q.chatId, q.messageId, lang === 'ru' ? '🇷🇺 Русский' : "🇺🇿 O'zbekcha");
    if (cur?.step === 'done') {
      await saveProfile(q.chatId, { lang });
      await startCustomerFlow(q.chatId);
      return true;
    }
    await saveProfile(q.chatId, { lang, step: 'phone' });
    await askPhone(q.chatId, lang);
    return true;
  }
  if (q.data === 'cm:refresh') {
    await answerCallbackQuery(q.id);
    await startCustomerFlow(q.chatId);
    return true;
  }
  if (q.data && MENU_BY_CB[q.data]) {
    await answerCallbackQuery(q.id);
    await handleCustomerButton(q.chatId, MENU_BY_CB[q.data], true);
    return true;
  }
  if (!q.data?.startsWith('cg:') && !q.data?.startsWith('bd:') && q.data !== 'cb:skip') return false;
  await answerCallbackQuery(q.id);
  const p = await getProfile(q.chatId);
  const t = TX[L(p?.lang)];
  const done = (label: string) =>
    q.messageId ? editTelegramMessage(q.chatId, q.messageId, `${q.messageText ?? ''}\n\n<b>${label}</b>`, { parseMode: 'HTML' }) : null;
  if (q.data.startsWith('cg:') && p?.step === 'gender') {
    const g = q.data === 'cg:ayol' ? 'ayol' : 'erkak';
    await done(g === 'ayol' ? t.female : t.male);
    await applyGender(q.chatId, g, p.lang);
  } else if (q.data.startsWith('bd:') && p?.step === 'birth' && q.messageId) {
    const [, lvl, val] = q.data.split(':');
    if (lvl === 'ok') {
      const [y, m, d] = val.split('-').map(Number);
      await editTelegramMessage(q.chatId, q.messageId, `${t.birth}\n\n<b>🎂 ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}</b>`);
      await finishRegistration(q.chatId, p, val, q.username);
    } else {
      const kb = birthKeyboard(lvl === 'y' ? 'year' : lvl === 'm' ? 'month' : lvl === 'd' ? 'day' : 'dec', val, L(p.lang));
      await editTelegramMessage(q.chatId, q.messageId, kb.text, { replyMarkup: kb.markup });
    }
  } else if (q.data === 'cb:skip' && p?.step === 'birth') {
    if (q.messageId) await editTelegramMessage(q.chatId, q.messageId, `${t.birth}\n\n<b>${t.skip}</b>`);
    await finishRegistration(q.chatId, p, null, q.username);
  }
  return true;
}

/** Do'konchi QR ni skanerlaganda: profil ma'lumotlari (token bo'yicha). */
export async function getProfileByQr(code: string) {
  const token = code.trim().startsWith(CUSTOMER_QR_PREFIX) ? code.trim().slice(CUSTOMER_QR_PREFIX.length) : null;
  if (!token) return null;
  const { data } = await createAdminClient().from('tg_profiles').select('*').eq('qr_token', token).eq('step', 'done').maybeSingle();
  return (data as TgProfile & { username: string | null }) ?? null;
}

/** Mini App uchun ro'yxatdan o'tish holati. */
export async function getRegistrationState(chatId: number) {
  const p = await getProfile(chatId);
  return { step: p?.step ?? null, lang: L(p?.lang), phone: p?.phone ?? null };
}

export async function getMyQrDataUrl(chatId: number) {
  const p = await getProfile(chatId);
  if (!p || p.step !== 'done') return null;
  let token = p.qr_token;
  if (!token) {
    token = newToken();
    await saveProfile(chatId, { qr_token: token });
  }
  return { qr: await customerQrDataUrl(token), name: p.full_name ?? '', phone: p.phone ?? '' };
}

async function getLinks(chatId: number) {
  const { data } = await createAdminClient().from('customer_telegram').select('customer_id, tenant_id').eq('chat_id', chatId);
  return (data ?? []) as { customer_id: string; tenant_id: string }[];
}

/** Mijoz ma'lumotlari (Mini App va bot tugmalari uchun). */
export async function getCustomerSummary(chatId: number) {
  const links = await getLinks(chatId);
  if (!links.length) return [];
  const db = createAdminClient();
  const ids = links.map((l) => l.customer_id);
  const [{ data: customers }, { data: tenants }, { data: orders }] = await Promise.all([
    db.from('customers').select('id, tenant_id, full_name, bonus_balance, total_debt').in('id', ids),
    db.from('tenants').select('id, name').in('id', links.map((l) => l.tenant_id)),
    db
      .from('orders')
      .select('id, customer_id, order_number, total_amount, created_at, status')
      .in('customer_id', ids)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);
  const loyalty = await Promise.all(((customers ?? []) as any[]).map((c) => getLoyaltyStatus(c.id).then((l) => l.cards)));
  return ((customers ?? []) as any[]).map((c, idx) => ({
    loyalty: loyalty[idx],
    customerId: c.id as string,
    storeName: ((tenants ?? []) as any[]).find((t) => t.id === c.tenant_id)?.name ?? '',
    fullName: c.full_name as string,
    bonus: Number(c.bonus_balance || 0),
    debt: Number(c.total_debt || 0),
    orders: ((orders ?? []) as any[])
      .filter((o) => o.customer_id === c.id)
      .map((o) => ({ id: o.id as string, number: o.order_number as string, total: Number(o.total_amount), date: o.created_at as string })),
  }));
}

/** Pastki tugmalar (Bonuslarim / Xaridlarim / Qarzim). null — mijoz tugmasi emas. */
export async function handleCustomerButton(chatId: number, text: string, fromInline = false): Promise<boolean> {
  if (![BTN_BONUS, BTN_PURCHASES, BTN_DEBT, BTN_QR].includes(text)) return false;
  // Eski menyu tugmalari: endi hammasi kabinetda — QR va «Kabinetga kirish» tugmasi.
  if (!fromInline) await sendTelegramMessage(chatId, '👇', { replyMarkup: { remove_keyboard: true } });
  const p = await getProfile(chatId);
  if (!p || p.step !== 'done') await startCustomerFlow(chatId);
  else await sendMyQr(chatId, p);
  return true;
}

/** Sotuvdan keyin mijozga chek (agar u botga ulangan bo'lsa). */
/** Mijozning sodiqlik kartalari holati va (berilgan bo'lsa) shu xariddagi sovg'alar. */
export async function getLoyaltyStatus(customerId: string, orderId?: string) {
  const db = createAdminClient();
  const { data: cust } = await db.from('customers').select('tenant_id').eq('id', customerId).maybeSingle();
  if (!cust) return { cards: [], rewards: [], earned: 0 };
  const tenantId = (cust as any).tenant_id;
  const [{ data: cards }, { data: prog }, { data: rew }, { data: hist }] = await Promise.all([
    db.from('loyalty_cards').select('id, name, min_amount, required_count, reward_bonus, reward_note').eq('tenant_id', tenantId).eq('is_active', true),
    db.from('loyalty_card_progress').select('card_id, stamps').eq('customer_id', customerId),
    orderId ? db.from('loyalty_rewards').select('card_id, reward_bonus, reward_note').eq('order_id', orderId) : Promise.resolve({ data: [] as any[] }),
    orderId ? db.from('customer_bonus_history').select('amount, type').eq('order_id', orderId).in('type', ['earn', 'cashback']) : Promise.resolve({ data: [] as any[] }),
  ]);
  const cardList = ((cards ?? []) as any[]).map((c) => ({
    id: c.id as string,
    name: c.name as string,
    minAmount: Number(c.min_amount),
    stamps: Number(((prog ?? []) as any[]).find((p) => p.card_id === c.id)?.stamps ?? 0),
    required: Number(c.required_count),
    rewardBonus: Number(c.reward_bonus),
    rewardNote: (c.reward_note as string | null) ?? null,
  }));
  const rewards = ((rew ?? []) as any[]).map((r) => ({
    name: cardList.find((c) => c.id === r.card_id)?.name ?? "Sodiqlik sovg'asi",
    bonus: Number(r.reward_bonus),
    note: (r.reward_note as string | null) ?? null,
  }));
  const rewardSum = rewards.reduce((a, r) => a + r.bonus, 0);
  const earned = ((hist ?? []) as any[]).reduce((a, h) => a + Number(h.amount), 0) - rewardSum;
  return { cards: cardList, rewards, earned: Math.max(earned, 0) };
}

function stampLine(stamps: number, required: number) {
  const n = Math.min(required, 12);
  const f = Math.min(Math.round((stamps / required) * n), n);
  return '●'.repeat(f) + '○'.repeat(n - f);
}

export async function sendReceiptToCustomer(input: {
  customerId: string;
  orderId?: string;
  orderNumber: string;
  total: number;
  items: { name: string; quantity: number; price: number }[];
}) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  const db = createAdminClient();
  const { data: links } = await db.from('customer_telegram').select('chat_id, tenant_id').eq('customer_id', input.customerId);
  if (!links?.length) return;
  const { data: c } = await db.from('customers').select('bonus_balance').eq('id', input.customerId).maybeSingle();
  const { data: t } = await db.from('tenants').select('name').eq('id', (links[0] as any).tenant_id).maybeSingle();
  const lines = input.items
    .slice(0, 25)
    .map((i) => `${i.name}\n   ${i.quantity} × ${fmt(i.price)} = ${fmt(i.quantity * i.price)}`)
    .join('\n');
  const loy = await getLoyaltyStatus(input.customerId, input.orderId);
  const loyText =
    loy.rewards
      .map((r) => `\n\n🎉 <b>Tabriklaymiz!</b> «${r.name}» kartasini to'ldirdingiz` + (r.bonus > 0 ? `\n+${fmt(r.bonus)} so'm bonus balansingizga qo'shildi` : '') + (r.note ? `\n🎁 Sovg'a: ${r.note}` : ''))
      .join('') +
    loy.cards
      .map((k) => `\n\n🎫 ${k.name}\n${stampLine(k.stamps, k.required)}  ${k.stamps}/${k.required}` + (k.required - k.stamps > 0 ? ` — sovg'agacha ${k.required - k.stamps} ta xarid` : ''))
      .join('');
  const text =
    `🧾 <b>${(t as any)?.name ?? 'Chek'}</b> · №${input.orderNumber}\n\n${lines}\n\n` +
    `<b>Jami: ${fmt(input.total)} so'm</b>` +
    (loy.earned > 0 ? `\n➕ Bonus: +${fmt(loy.earned)} so'm` : '') +
    (c ? `\n🎁 Bonus balansingiz: ${fmt(Number((c as any).bonus_balance || 0))} so'm` : '') +
    loyText +
    `\n\nXaridingiz uchun rahmat!`;
  for (const l of links as { chat_id: number }[]) {
    await sendTelegramMessage(l.chat_id, text, { replyMarkup: customerKeyboard() });
  }
}

/**
 * Bir martalik: eski pastki (katta) tugmalarni ro'yxatdan o'tgan
 * mijozlardan olib tashlaydi — menyu endi xabar ostida.
 */
export async function migrateCustomerKeyboards() {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  const db = createAdminClient();
  const { data } = await db.from('tg_profiles').select('chat_id').eq('step', 'done').eq('kb_v2', false).limit(500);
  for (const r of (data ?? []) as { chat_id: number }[]) {
    await db.from('tg_profiles').update({ kb_v2: true }).eq('chat_id', r.chat_id);
  }
}

/** Bitta xarid cheki (faqat shu chatga bog'langan mijozniki bo'lsa). */
export async function getCustomerReceipt(chatId: number, orderId: string) {
  const links = await getLinks(chatId);
  if (!links.length) return null;
  const db = createAdminClient();
  const { data: o } = await db
    .from('orders')
    .select('id, tenant_id, customer_id, order_number, created_at, total_amount, discount_amount, paid_amount, debt_amount')
    .eq('id', orderId)
    .maybeSingle();
  if (!o || !links.some((l) => l.customer_id === (o as any).customer_id)) return null;
  const order = o as any;
  const [{ data: items }, { data: pays }, { data: methods }, { data: t }, { data: cs }, { data: extra }] = await Promise.all([
    db.from('order_items').select('quantity, price, subtotal, products(name_i18n)').eq('order_id', orderId),
    db.from('payments').select('amount, payment_type').eq('order_id', orderId),
    db.from('payment_methods').select('code, display_name').eq('tenant_id', order.tenant_id),
    db.from('tenants').select('name').eq('id', order.tenant_id).maybeSingle(),
    db
      .from('company_settings')
      .select('company_name, company_address, company_phone, tax_id, legal_entity_info, receipt_qr_content, receipt_footer_text')
      .eq('tenant_id', order.tenant_id)
      .maybeSingle(),
    db.from('orders').select('cashier:profiles!orders_cashier_id_fkey(full_name), customers(full_name, phone)').eq('id', orderId).maybeSingle(),
  ]);
  const label = (code: string) => ((methods ?? []) as any[]).find((m) => m.code === code)?.display_name ?? code;
  const c = (cs ?? {}) as any;
  const x = (extra ?? {}) as any;
  const list = ((items ?? []) as any[]).map((i) => ({
    name: i.products?.name_i18n?.uz ?? '—',
    quantity: Number(i.quantity),
    price: Number(i.price),
    subtotal: Number(i.subtotal ?? Number(i.price) * Number(i.quantity)),
  }));
  return {
    store: (t as any)?.name ?? '',
    company: {
      name: (c.company_name as string) || ((t as any)?.name ?? ''),
      address: (c.company_address as string) || null,
      phone: (c.company_phone as string) || null,
      taxId: (c.tax_id as string) || null,
      legalEntityInfo: (c.legal_entity_info as string) || null,
      qrContent: (c.receipt_qr_content as string) || null,
      footerText: (c.receipt_footer_text as string) || null,
    },
    cashier: (x.cashier?.full_name as string) || null,
    customer: (x.customers?.full_name as string) || (x.customers?.phone as string) || null,
    number: order.order_number as string,
    date: order.created_at as string,
    subtotal: list.reduce((a, i) => a + i.subtotal, 0),
    total: Number(order.total_amount),
    discount: Number(order.discount_amount || 0),
    debt: Number(order.debt_amount || 0),
    items: list,
    payments: ((pays ?? []) as any[]).map((p) => ({ label: label(p.payment_type), amount: Number(p.amount) })),
  };
}

/**
 * Do'kon yangi mijoz qo'shganda: shu raqam botda ro'yxatdan o'tgan bo'lsa —
 * mijoz avtomatik botga bog'lanadi va xaridorga xabar boradi (bonus va cheklar endi botga keladi).
 */
export async function linkNewCustomerToBot(tenantId: string, customerId: string, phone: string | null | undefined) {
  if (!phone) return false;
  const tail = phoneTail(phone);
  if (tail.length < 9) return false;
  const db = createAdminClient();
  const { data: prof } = await db.from('tg_profiles').select('chat_id, username, lang, step').like('phone', `%${tail}`).eq('step', 'done').limit(1).maybeSingle();
  if (!prof) return false;
  const p = prof as { chat_id: number; username: string | null; lang: string | null };
  const { data: exists } = await db.from('customer_telegram').select('id').eq('customer_id', customerId).eq('chat_id', p.chat_id).maybeSingle();
  if (exists) return true;
  await db.from('customer_telegram').insert({ tenant_id: tenantId, customer_id: customerId, chat_id: p.chat_id, username: p.username ?? null } as any);
  const { data: t } = await db.from('tenants').select('name').eq('id', tenantId).maybeSingle();
  const shop = (t as any)?.name ?? "do'kon";
  await sendTelegramMessage(
    p.chat_id,
    p.lang === 'ru'
      ? `✅ Вы добавлены в клиенты магазина <b>${shop}</b>!\n\nТеперь бонусы и чеки этого магазина будут приходить в этот бот.`
      : `✅ Siz <b>${shop}</b> mijozlari ro'yxatiga qo'shildingiz!\n\nEndi bu do'kondagi bonus va cheklaringiz shu botga keladi.`,
  ).catch(() => null);
  return true;
}

/**
 * Ommaviy import (Billz, Excel) dan keyin: botda ro'yxatdan o'tgan raqamlar shu do'kon mijozlariga
 * bog'lanadi va har bir xaridorga bittadan xabar boradi. Bot profilidagi ism o'zgarmaydi.
 */
export async function linkImportedCustomersToBot(tenantId: string, list: { id: string; phone: string | null }[]) {
  const items = list.filter((c) => c.phone && phoneTail(c.phone).length === 9);
  if (!items.length) return 0;
  const db = createAdminClient();
  const { data: profs } = await db.from('tg_profiles').select('chat_id, phone, username, lang').eq('step', 'done').not('phone', 'is', null).limit(200000);
  const byTail = new Map<string, { chat_id: number; username: string | null; lang: string | null }>();
  for (const p of (profs ?? []) as any[]) byTail.set(phoneTail(p.phone), p);
  const rows: { tenant_id: string; customer_id: string; chat_id: number; username: string | null }[] = [];
  const notify = new Map<number, string | null>();
  for (const c of items) {
    const p = byTail.get(phoneTail(c.phone!));
    if (!p) continue;
    rows.push({ tenant_id: tenantId, customer_id: c.id, chat_id: p.chat_id, username: p.username ?? null });
    notify.set(p.chat_id, p.lang);
  }
  if (!rows.length) return 0;
  await db.from('customer_telegram').upsert(rows as any, { onConflict: 'customer_id,chat_id', ignoreDuplicates: true });
  const { data: t } = await db.from('tenants').select('name').eq('id', tenantId).maybeSingle();
  const shop = (t as any)?.name ?? "do'kon";
  for (const [chatId, lang] of notify) {
    await sendTelegramMessage(
      chatId,
      lang === 'ru'
        ? `✅ Вы добавлены в клиенты магазина <b>${shop}</b>!\n\nТеперь бонусы и чеки этого магазина будут приходить в этот бот.`
        : `✅ Siz <b>${shop}</b> mijozlari ro'yxatiga qo'shildingiz!\n\nEndi bu do'kondagi bonus va cheklaringiz shu botga keladi.`,
    ).catch(() => null);
    await new Promise((r) => setTimeout(r, 40));
  }
  return rows.length;
}

/** Mijozning bot «bosh sahifasi»ni (QR + matn) yangilaydi — buyurtma holati o'zgarganda. */
export async function refreshCustomerHome(chatId: number) {
  const p = await getProfile(chatId);
  if (!p || p.step !== 'done') return;
  await sendMyQr(chatId, p);
}
