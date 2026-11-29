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
const MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
const BIRTH_TEXT = "<b>4/4.</b> Tug'ilgan sanangiz (ixtiyoriy) — tug'ilgan kuningizda do'konlar sovg'a bonus berishi mumkin 🎂";

type Btn = { text: string; callback_data: string };
const chunk = (a: Btn[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const skipRow: Btn[] = [{ text: BTN_SKIP, callback_data: 'cb:skip' }];

/** Sana tanlash tugmalari: o'n yillik → yil → oy → kun. */
function birthKeyboard(level: 'dec' | 'year' | 'month' | 'day', v?: string) {
  const now = new Date().getFullYear();
  let rows: Btn[][] = [];
  let hint = '';
  if (level === 'dec') {
    hint = 'Tug\'ilgan yilingiz qaysi oraliqda?';
    const decs: Btn[] = [];
    for (let d = 1950; d <= now - 10; d += 10) decs.push({ text: `${d}–${Math.min(d + 9, now)}`, callback_data: `bd:y:${d}` });
    rows = chunk(decs.reverse(), 2);
  } else if (level === 'year') {
    const d = +v!;
    hint = 'Yilni tanlang:';
    const ys: Btn[] = [];
    for (let y = d; y <= Math.min(d + 9, now); y++) ys.push({ text: String(y), callback_data: `bd:m:${y}` });
    rows = [...chunk(ys, 5), [{ text: '⬅️ Orqaga', callback_data: 'bd:dec' }]];
  } else if (level === 'month') {
    hint = `${v} — oyni tanlang:`;
    const ms = MONTHS.map((m, i) => ({ text: m, callback_data: `bd:d:${v}-${String(i + 1).padStart(2, '0')}` }));
    rows = [...chunk(ms, 4), [{ text: '⬅️ Orqaga', callback_data: `bd:y:${Math.floor(+v! / 10) * 10}` }]];
  } else {
    const [y, m] = v!.split('-').map(Number);
    hint = `${MONTHS[m - 1]} ${y} — kunni tanlang:`;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ds = Array.from({ length: days }, (_, i) => ({ text: String(i + 1), callback_data: `bd:ok:${v}-${String(i + 1).padStart(2, '0')}` }));
    rows = [...chunk(ds, 7), [{ text: '⬅️ Orqaga', callback_data: `bd:m:${y}` }]];
  }
  return { text: `${BIRTH_TEXT}\n\n${hint}`, markup: { inline_keyboard: [...rows, skipRow] } };
}

/** QR ichidagi matn: do'kon skaneri shu prefiksni taniydi. */
export const CUSTOMER_QR_PREFIX = 'MERKO-C:';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

function appUrl() {
  return (process.env.APP_URL || 'https://srm.casme.uz').replace(/\/$/, '');
}

/** Mijoz menyusi — xabar ostidagi (inline) tugmalar. */
export function customerKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: BTN_BONUS, callback_data: 'cm:bonus' },
        { text: BTN_PURCHASES, callback_data: 'cm:buy' },
      ],
      [
        { text: BTN_DEBT, callback_data: 'cm:debt' },
        { text: BTN_QR, callback_data: 'cm:qr' },
      ],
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
    await sendTelegramMessage(chatId, `Xush kelibsiz, ${p.full_name ?? ''}! 👋`, { replyMarkup: { remove_keyboard: true } });
    await saveProfile(chatId, { kb_v2: true } as any);
    await sendTelegramMessage(chatId, "Bonus, xarid va qarzlaringizni ko'ring:", { replyMarkup: customerKeyboard() });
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
      const kb = birthKeyboard('dec');
      await sendTelegramMessage(chatId, "Sanani yuqoridagi tugmalardan tanlang 👇\n\n" + kb.text, { replyMarkup: kb.markup });
      return true;
    }
    await finishRegistration(chatId, p, d!.toISOString().slice(0, 10), username);
    return true;
  }
  return false;
}

async function applyGender(chatId: number, g: 'erkak' | 'ayol') {
  await saveProfile(chatId, { gender: g, step: 'birth' });
  const kb = birthKeyboard('dec');
  await sendTelegramMessage(chatId, kb.text, { replyMarkup: kb.markup });
}

async function finishRegistration(chatId: number, p: TgProfile, birth: string | null, username?: string | null) {
  const token = p.qr_token ?? newToken();
  await saveProfile(chatId, { birth_date: birth, step: 'done', qr_token: token, kb_v2: true } as any);
  const linked = p.phone ? await linkExistingByPhone(chatId, p.phone, username) : 0;
  await sendTelegramMessage(
    chatId,
    `✅ Ro'yxatdan o'tdingiz!` + (linked ? `\n\nSiz allaqachon ${linked} ta do'kon mijozisiz — bonus va xaridlaringiz shu yerda.` : ''),
    { replyMarkup: { remove_keyboard: true } }
  );
  await setMenuButton(chatId, 'Kabinet', `${appUrl()}/c`);
  await sendMyQr(chatId, { ...p, birth_date: birth, step: 'done', qr_token: token });
}

/** Xabar ostidagi (inline) tugmalar: jins tanlash va sanani o'tkazib yuborish. */
export async function handleCustomerCallback(q: { id: string; data?: string; chatId: number; messageId?: number; messageText?: string; username?: string }) {
  if (q.data && MENU_BY_CB[q.data]) {
    await answerCallbackQuery(q.id);
    await handleCustomerButton(q.chatId, MENU_BY_CB[q.data], true);
    return true;
  }
  if (!q.data?.startsWith('cg:') && !q.data?.startsWith('bd:') && q.data !== 'cb:skip') return false;
  await answerCallbackQuery(q.id);
  const p = await getProfile(q.chatId);
  const done = (label: string) =>
    q.messageId ? editTelegramMessage(q.chatId, q.messageId, `${q.messageText ?? ''}\n\n<b>${label}</b>`, { parseMode: 'HTML' }) : null;
  if (q.data.startsWith('cg:') && p?.step === 'gender') {
    const g = q.data === 'cg:ayol' ? 'ayol' : 'erkak';
    await done(g === 'ayol' ? BTN_FEMALE : BTN_MALE);
    await applyGender(q.chatId, g);
  } else if (q.data.startsWith('bd:') && p?.step === 'birth' && q.messageId) {
    const [, lvl, val] = q.data.split(':');
    if (lvl === 'ok') {
      const [y, m, d] = val.split('-').map(Number);
      await editTelegramMessage(q.chatId, q.messageId, `${BIRTH_TEXT}\n\n<b>🎂 ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}</b>`);
      await finishRegistration(q.chatId, p, val, q.username);
    } else {
      const kb = birthKeyboard(lvl === 'y' ? 'year' : lvl === 'm' ? 'month' : lvl === 'd' ? 'day' : 'dec', val);
      await editTelegramMessage(q.chatId, q.messageId, kb.text, { replyMarkup: kb.markup });
    }
  } else if (q.data === 'cb:skip' && p?.step === 'birth') {
    if (q.messageId) await editTelegramMessage(q.chatId, q.messageId, `${BIRTH_TEXT}\n\n<b>${BTN_SKIP}</b>`);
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
  if (!fromInline) {
    // Eski pastki klaviaturani olib tashlaymiz — menyu endi xabar ostida.
    await sendTelegramMessage(chatId, '👇', { replyMarkup: { remove_keyboard: true } });
  }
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
    await sendTelegramMessage(r.chat_id, 'Menyu yangilandi 👇', { replyMarkup: { remove_keyboard: true } });
    await sendTelegramMessage(r.chat_id, "Bonus, xarid va qarzlaringizni ko'ring:", { replyMarkup: customerKeyboard() });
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
  const [{ data: items }, { data: pays }, { data: methods }, { data: t }] = await Promise.all([
    db.from('order_items').select('quantity, price, products(name_i18n)').eq('order_id', orderId),
    db.from('payments').select('amount, payment_type').eq('order_id', orderId),
    db.from('payment_methods').select('code, display_name').eq('tenant_id', order.tenant_id),
    db.from('tenants').select('name').eq('id', order.tenant_id).maybeSingle(),
  ]);
  const label = (code: string) => ((methods ?? []) as any[]).find((m) => m.code === code)?.display_name ?? code;
  return {
    store: (t as any)?.name ?? '',
    number: order.order_number as string,
    date: order.created_at as string,
    total: Number(order.total_amount),
    discount: Number(order.discount_amount || 0),
    debt: Number(order.debt_amount || 0),
    items: ((items ?? []) as any[]).map((i) => ({
      name: i.products?.name_i18n?.uz ?? '—',
      quantity: Number(i.quantity),
      price: Number(i.price),
    })),
    payments: ((pays ?? []) as any[]).map((p) => ({ label: label(p.payment_type), amount: Number(p.amount) })),
  };
}
