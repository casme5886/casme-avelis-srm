import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { callTelegramApi, sendTelegramMessage, answerCallbackQuery, editTelegramMessage } from './client';

// =====================================================================
// MIJOZLAR UCHUN BOT: do'konda ro'yxatga olingan xaridor telefon
// raqamini ulaydi va bonus, xaridlar, qarzni ko'radi; har xariddan
// keyin chek oladi. Bitta bot — barcha Merko do'konlari uchun.
// =====================================================================

export const BTN_BONUS = '🎁 Bonuslarim';
export const BTN_PURCHASES = '🧾 Xaridlarim';
export const BTN_DEBT = '💳 Qarzim';
export const BTN_QR = '🔳 QR kodim';
const BTN_CONTACT = '📱 Raqamni yuborish';
const BTN_MALE = '👨 Erkak';
const BTN_FEMALE = '👩 Ayol';
const BTN_SKIP = "⏭ O'tkazib yuborish";
const GENDER_KB = { inline_keyboard: [[{ text: BTN_MALE, callback_data: 'cg:erkak' }, { text: BTN_FEMALE, callback_data: 'cg:ayol' }]] };
const SKIP_KB = { inline_keyboard: [[{ text: BTN_SKIP, callback_data: 'cb:skip' }]] };

/** QR ichidagi matn: do'kon skaneri shu prefiksni taniydi. */
export const CUSTOMER_QR_PREFIX = 'MERKO-C:';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

function appUrl() {
  return (process.env.APP_URL || 'https://srm.casme.uz').replace(/\/$/, '');
}

export function customerKeyboard() {
  return {
    keyboard: [[{ text: BTN_BONUS }, { text: BTN_PURCHASES }], [{ text: BTN_DEBT }, { text: BTN_QR }]],
    resize_keyboard: true,
    is_persistent: true,
  };
}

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
    await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: form });
  } catch (e) {
    console.error('[telegram sendPhoto]', e instanceof Error ? e.message : e);
  }
}

async function sendMyQr(chatId: number, p: TgProfile) {
  let token = p.qr_token;
  if (!token) {
    token = newToken();
    await saveProfile(chatId, { qr_token: token });
  }
  await sendPhoto(
    chatId,
    await customerQrPng(token),
    `🔳 <b>Sizning Merko QR kodingiz</b>\n\n${p.full_name ?? ''} · ${p.phone ?? ''}\n\nIstalgan Merko do'koniga borganingizda kassirga shu QR kodni ko'rsating — sizni mijozlar ro'yxatiga bir zumda qo'shadi, bonuslar va cheklar shu botga keladi.`,
    customerKeyboard()
  );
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

function askPhone(chatId: number, again = false) {
  return sendTelegramMessage(
    chatId,
    again
      ? "Raqam noto'g'ri ko'rinadi. Pastdagi tugmani bosing yoki raqamni shunday yozing: <b>90 123 45 67</b>"
      : `Assalomu alaykum! 👋\n\nMerko ishlatuvchi do'konlardan xarid qilib, bonuslaringizni oling! 🎁\n\nBir marta ro'yxatdan o'ting — keyin kassada QR kodingizni ko'rsatsangiz, bonuslar va cheklar shu yerga keladi.\n\n<b>1/4.</b> Telefon raqamingizni yuboring (tugma orqali yoki yozib):`,
    { replyMarkup: { keyboard: [[{ text: BTN_CONTACT, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } }
  );
}

/** /start (havolasiz) — xodim bo'lmagan foydalanuvchi uchun. */
export async function startCustomerFlow(chatId: number) {
  const p = await getProfile(chatId);
  if (p && p.step === 'done') {
    await sendTelegramMessage(chatId, `Xush kelibsiz, ${p.full_name ?? ''}! 👋\nPastdagi tugmalar orqali bonus, xarid va qarzlaringizni ko'ring.`, {
      replyMarkup: customerKeyboard(),
    });
    await setMenuButton(chatId, 'Kabinet', `${appUrl()}/c`);
    return;
  }
  await saveProfile(chatId, { step: 'phone' });
  await askPhone(chatId);
}

async function acceptPhone(chatId: number, phone: string, username?: string | null) {
  await saveProfile(chatId, { phone, step: 'name', username: username ?? null });
  await sendTelegramMessage(chatId, '<b>2/4.</b> Ismingizni yozing (familiya shart emas):', { replyMarkup: { remove_keyboard: true } });
}

/** Kontakt tugmasi bosilganda. */
export async function handleContact(chatId: number, contact: { phone_number: string; user_id?: number }, fromId?: number, username?: string) {
  if (!contact.user_id || contact.user_id !== fromId) {
    await sendTelegramMessage(chatId, "Iltimos, aynan o'zingizning raqamingizni yuboring.");
    return;
  }
  const phone = normalizePhone(contact.phone_number);
  if (!phone) return askPhone(chatId, true);
  const p = await getProfile(chatId);
  if (p?.step === 'done') {
    await saveProfile(chatId, { phone });
    await linkExistingByPhone(chatId, phone, username);
    await sendTelegramMessage(chatId, '✅ Raqamingiz yangilandi.', { replyMarkup: customerKeyboard() });
    return;
  }
  await acceptPhone(chatId, phone, username);
}

/**
 * Ro'yxatdan o'tish bosqichlaridagi matnli javoblar. true — xabar shu
 * yerda qayta ishlandi (buyruqlarga uzatilmaydi).
 */
export async function handleCustomerText(chatId: number, text: string, username?: string): Promise<boolean> {
  if (text.startsWith('/')) return false;
  const p = await getProfile(chatId);
  if (!p || p.step === 'done') return false;

  if (p.step === 'phone') {
    const phone = normalizePhone(text);
    if (!phone) {
      await askPhone(chatId, true);
      return true;
    }
    await acceptPhone(chatId, phone, username);
    return true;
  }

  if (p.step === 'name') {
    const name = text.replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 80 || /\d{3,}/.test(name)) {
      await sendTelegramMessage(chatId, 'Iltimos, ismingizni to\'g\'ri yozing (masalan: Dilnoza):');
      return true;
    }
    await saveProfile(chatId, { full_name: name, step: 'gender' });
    await sendTelegramMessage(chatId, '<b>3/4.</b> Jinsingizni tanlang:', { replyMarkup: GENDER_KB });
    return true;
  }

  if (p.step === 'gender') {
    const g = text === BTN_MALE ? 'erkak' : text === BTN_FEMALE ? 'ayol' : null;
    if (!g) await sendTelegramMessage(chatId, 'Yuqoridagi tugmalardan birini tanlang:', { replyMarkup: GENDER_KB });
    else await applyGender(chatId, g);
    return true;
  }

  if (p.step === 'birth') {
    if (text === BTN_SKIP) {
      await finishRegistration(chatId, p, null, username);
      return true;
    }
    const m = text.trim().match(/^(\d{1,2})[./\-\s](\d{1,2})[./\-\s](\d{4})$/);
    const d = m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
    const ok = d && d.getUTCDate() === +m![1] && +m![3] >= 1920 && d < new Date();
    if (!ok) {
      await sendTelegramMessage(chatId, "Sana noto'g'ri. Masalan: <b>15.03.1995</b> — yoki «O'tkazib yuborish»ni bosing.", { replyMarkup: SKIP_KB });
      return true;
    }
    await finishRegistration(chatId, p, d!.toISOString().slice(0, 10), username);
    return true;
  }
  return false;
}

async function applyGender(chatId: number, g: 'erkak' | 'ayol') {
  await saveProfile(chatId, { gender: g, step: 'birth' });
  await sendTelegramMessage(
    chatId,
    "<b>4/4.</b> Tug'ilgan sanangiz (ixtiyoriy) — tug'ilgan kuningizda do'konlar sovg'a bonus berishi mumkin 🎂\n\nShunday yozing: <b>15.03.1995</b>",
    { replyMarkup: SKIP_KB }
  );
}

async function finishRegistration(chatId: number, p: TgProfile, birth: string | null, username?: string | null) {
  const token = p.qr_token ?? newToken();
  await saveProfile(chatId, { birth_date: birth, step: 'done', qr_token: token });
  const linked = p.phone ? await linkExistingByPhone(chatId, p.phone, username) : 0;
  await sendTelegramMessage(
    chatId,
    `✅ Ro'yxatdan o'tdingiz!` + (linked ? `\n\nSiz allaqachon ${linked} ta do'kon mijozisiz — bonus va xaridlaringiz shu yerda.` : ''),
    { replyMarkup: customerKeyboard() }
  );
  await setMenuButton(chatId, 'Kabinet', `${appUrl()}/c`);
  await sendMyQr(chatId, { ...p, birth_date: birth, step: 'done', qr_token: token });
}

/** Xabar ostidagi (inline) tugmalar: jins tanlash va sanani o'tkazib yuborish. */
export async function handleCustomerCallback(q: { id: string; data?: string; chatId: number; messageId?: number; messageText?: string; username?: string }) {
  if (!q.data?.startsWith('cg:') && q.data !== 'cb:skip') return false;
  await answerCallbackQuery(q.id);
  const p = await getProfile(q.chatId);
  const done = (label: string) =>
    q.messageId ? editTelegramMessage(q.chatId, q.messageId, `${q.messageText ?? ''}\n\n<b>${label}</b>`, { parseMode: 'HTML' }) : null;
  if (q.data.startsWith('cg:') && p?.step === 'gender') {
    const g = q.data === 'cg:ayol' ? 'ayol' : 'erkak';
    await done(g === 'ayol' ? BTN_FEMALE : BTN_MALE);
    await applyGender(q.chatId, g);
  } else if (q.data === 'cb:skip' && p?.step === 'birth') {
    await done(BTN_SKIP);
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
  return ((customers ?? []) as any[]).map((c) => ({
    customerId: c.id as string,
    storeName: ((tenants ?? []) as any[]).find((t) => t.id === c.tenant_id)?.name ?? '',
    fullName: c.full_name as string,
    bonus: Number(c.bonus_balance || 0),
    debt: Number(c.total_debt || 0),
    orders: ((orders ?? []) as any[])
      .filter((o) => o.customer_id === c.id)
      .map((o) => ({ number: o.order_number as string, total: Number(o.total_amount), date: o.created_at as string })),
  }));
}

/** Pastki tugmalar (Bonuslarim / Xaridlarim / Qarzim). null — mijoz tugmasi emas. */
export async function handleCustomerButton(chatId: number, text: string): Promise<boolean> {
  if (![BTN_BONUS, BTN_PURCHASES, BTN_DEBT, BTN_QR].includes(text)) return false;
  if (text === BTN_QR) {
    const p = await getProfile(chatId);
    if (!p || p.step !== 'done') await startCustomerFlow(chatId);
    else await sendMyQr(chatId, p);
    return true;
  }
  const list = await getCustomerSummary(chatId);
  if (!list.length) {
    const p = await getProfile(chatId);
    if (!p || p.step !== 'done') await startCustomerFlow(chatId);
    else
      await sendTelegramMessage(chatId, "Hali birorta do'kon mijozi emassiz. Xarid qilganda kassirga «🔳 QR kodim»ni ko'rsating.", {
        replyMarkup: customerKeyboard(),
      });
    return true;
  }
  let msg = '';
  if (text === BTN_BONUS) {
    msg = '🎁 <b>Bonuslaringiz</b>\n\n' + list.map((c) => `${c.storeName}: <b>${fmt(c.bonus)}</b> so'm`).join('\n');
  } else if (text === BTN_DEBT) {
    msg = '💳 <b>Qarzlaringiz</b>\n\n' + list.map((c) => `${c.storeName}: ${c.debt > 0 ? `<b>${fmt(c.debt)}</b> so'm` : "qarz yo'q ✅"}`).join('\n');
  } else {
    const rows = list.flatMap((c) => c.orders.slice(0, 10).map((o) => ({ ...o, store: c.storeName })));
    rows.sort((a, b) => b.date.localeCompare(a.date));
    msg = rows.length
      ? '🧾 <b>So\'nggi xaridlar</b>\n\n' +
        rows
          .slice(0, 10)
          .map((o) => `${new Date(o.date).toLocaleDateString('ru-RU')} · ${o.store} · ${fmt(o.total)} so'm`)
          .join('\n')
      : "Hali xarid yo'q.";
  }
  await sendTelegramMessage(chatId, msg, { replyMarkup: customerKeyboard() });
  return true;
}

/** Sotuvdan keyin mijozga chek (agar u botga ulangan bo'lsa). */
export async function sendReceiptToCustomer(input: {
  customerId: string;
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
  const text =
    `🧾 <b>${(t as any)?.name ?? 'Chek'}</b> · №${input.orderNumber}\n\n${lines}\n\n` +
    `<b>Jami: ${fmt(input.total)} so'm</b>` +
    (c ? `\n🎁 Bonus balansingiz: ${fmt(Number((c as any).bonus_balance || 0))} so'm` : '') +
    `\n\nXaridingiz uchun rahmat!`;
  for (const l of links as { chat_id: number }[]) {
    await sendTelegramMessage(l.chat_id, text);
  }
}
