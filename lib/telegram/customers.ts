import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { callTelegramApi, sendTelegramMessage } from './client';

// =====================================================================
// MIJOZLAR UCHUN BOT: do'konda ro'yxatga olingan xaridor telefon
// raqamini ulaydi va bonus, xaridlar, qarzni ko'radi; har xariddan
// keyin chek oladi. Bitta bot — barcha Merko do'konlari uchun.
// =====================================================================

export const BTN_BONUS = '🎁 Bonuslarim';
export const BTN_PURCHASES = '🧾 Xaridlarim';
export const BTN_DEBT = '💳 Qarzim';
const BTN_CONTACT = '📱 Raqamni yuborish';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

function appUrl() {
  return (process.env.APP_URL || 'https://srm.casme.uz').replace(/\/$/, '');
}

export function customerKeyboard() {
  return {
    keyboard: [[{ text: BTN_BONUS }, { text: BTN_PURCHASES }], [{ text: BTN_DEBT }]],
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

function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length === 9) return '+998' + d;
  return '+' + d;
}

/** /start (havolasiz) — xodim bo'lmagan foydalanuvchi uchun. */
export async function startCustomerFlow(chatId: number) {
  const links = await getLinks(chatId);
  if (links.length) {
    await sendTelegramMessage(chatId, `Xush kelibsiz! 👋\nQuyidagi tugmalar orqali bonus, xarid va qarzlaringizni ko'ring.`, {
      replyMarkup: customerKeyboard(),
    });
    await setMenuButton(chatId, 'Kabinet', `${appUrl()}/c`);
    return;
  }
  await sendTelegramMessage(
    chatId,
    `Assalomu alaykum! 👋\n\nMerko do'konlaridagi bonuslaringiz, xaridlaringiz va cheklaringizni shu yerda ko'rishingiz mumkin.\n\nBoshlash uchun pastdagi tugma orqali telefon raqamingizni yuboring.`,
    {
      replyMarkup: {
        keyboard: [[{ text: BTN_CONTACT, request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    }
  );
}

/** Kontakt yuborilganda — shu raqamli mijozlarni barcha do'konlardan topib bog'laymiz. */
export async function handleContact(chatId: number, contact: { phone_number: string; user_id?: number }, fromId?: number, username?: string) {
  if (!contact.user_id || contact.user_id !== fromId) {
    await sendTelegramMessage(chatId, "Iltimos, aynan o'zingizning raqamingizni tugma orqali yuboring.");
    return;
  }
  const phone = normalizePhone(contact.phone_number);
  const db = createAdminClient();
  const { data: customers } = await db
    .from('customers')
    .select('id, tenant_id, full_name')
    .eq('phone', phone)
    .is('deleted_at', null);
  if (!customers?.length) {
    await sendTelegramMessage(
      chatId,
      `Bu raqam (${phone}) hali birorta do'konda mijoz sifatida ro'yxatdan o'tmagan.\n\nXarid qilganingizda kassirga raqamingizni ayting — keyin bu yerda bonus va cheklaringiz ko'rinadi.`,
      { replyMarkup: { remove_keyboard: true } }
    );
    return;
  }
  for (const c of customers as { id: string; tenant_id: string }[]) {
    await db.from('customer_telegram').upsert(
      { tenant_id: c.tenant_id, customer_id: c.id, chat_id: chatId, username: username ?? null },
      { onConflict: 'customer_id,chat_id' }
    );
  }
  const { data: tenants } = await db.from('tenants').select('id, name').in('id', customers.map((c: any) => c.tenant_id));
  const names = (tenants ?? []).map((t: any) => `• ${t.name}`).join('\n');
  await sendTelegramMessage(chatId, `✅ Raqamingiz ulandi!\n\nSiz quyidagi do'kon(lar) mijozisiz:\n${names}\n\nEndi har xariddan keyin chekingiz shu yerga keladi.`, {
    replyMarkup: customerKeyboard(),
  });
  await setMenuButton(chatId, 'Kabinet', `${appUrl()}/c`);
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
  if (![BTN_BONUS, BTN_PURCHASES, BTN_DEBT].includes(text)) return false;
  const list = await getCustomerSummary(chatId);
  if (!list.length) {
    await startCustomerFlow(chatId);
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
