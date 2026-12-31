import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { handleCustomerButton, handleCustomerText, startCustomerFlow, setMenuButton } from './customers';
import { sendTelegramMessage } from './client';
import {
  lowStockTemplate,
  expiringBatchTemplate,
  dailySalesReportTemplate,
  customerDebtListTemplate,
  cashierStatusListTemplate,
  recentOrdersListTemplate,
} from './templates';
import type { UserRole } from '@/lib/auth/get-current-user';
import { appUrl } from '@/lib/config/app-url';

/**
 * Telegram bot buyruq-dispetcheri. Webhook route (`/api/webhooks/
 * telegram`) HAR bir kiruvchi matnli xabar uchun shu funksiyani
 * chaqiradi.
 *
 * ⚠️ MUHIM ARXITEKTURA ESLATMASI ("yangi biznes logika yozmang"
 * talabiga javoban): bu fayl mavjud Server Action'larni TO'G'RIDAN-
 * TO'G'RI chaqira OLMAYDI — ular `requireRole()` orqali Supabase Auth
 * SESSIYASINI talab qiladi, Telegram webhook kontekstida esa hech
 * qanday foydalanuvchi sessiyasi YO'Q (xuddi tashqi API/webhook
 * yoki cron route'lar kabi). Shuning uchun bu yerda action'larning
 * ICHIDAGI BIR XIL so'rovlari/view'lari (`v_low_stock`, `v_order_profit`
 * va h.k.) service-role client orqali QAYTA ISHLATILADI — bu YANGI
 * biznes qoida EMAS, balki mavjud ma'lumot-olish mantig'ini boshqa
 * (sessiyasiz) kontekstga moslashtirish.
 */

type TelegramCommandContext = {
  chatId: number;
  employeeId: string;
  fullName: string;
  role: UserRole;
};

// =====================================================================
// BOG'LANISH / ROL TEKSHIRUVI
// =====================================================================
type ResolveResult =
  | { linked: false }
  | { linked: true; hasPermission: false }
  | { linked: true; hasPermission: true; employeeId: string; fullName: string; role: UserRole; tenantId: string };

async function resolveTelegramUser(chatId: number): Promise<ResolveResult> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from('telegram_users')
    .select('employee_id, profiles!inner(full_name, role, is_active, tenant_id)')
    .eq('chat_id', chatId)
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data || !(data as any).profiles?.is_active) {
    return { linked: false };
  }

  const profile = (data as any).profiles as { full_name: string; role: UserRole; is_active: boolean; tenant_id: string };
  const hasPermission = profile.role === 'admin' || profile.role === 'menejer';

  if (!hasPermission) {
    return { linked: true, hasPermission: false };
  }

  return {
    linked: true,
    hasPermission: true,
    employeeId: data.employee_id as string,
    fullName: profile.full_name,
    role: profile.role,
    tenantId: profile.tenant_id,
  };
}

/** Xodim faoliyatini kuzatish uchun `last_seen`ni yangilaydi — javobni bloklamaydi (fire-and-forget). */
function touchLastSeen(chatId: number): void {
  const supabase = createAdminClient();
  supabase
    .from('telegram_users')
    .update({ last_seen: new Date().toISOString() })
    .eq('chat_id', chatId)
    .then(undefined, () => {
      /* jim — bu faqat kuzatuv, funksionallikka ta'sir qilmaydi */
    });
}

// =====================================================================
// /start — BOG'LASH OQIMI (talab #5/#6'dan MUSTASNO — o'zi ULARNI
// o'rnatadi, shuning uchun oldindan bog'lanish talab qilinmaydi)
// =====================================================================
async function handleStart(
  chatId: number,
  token: string | undefined,
  username: string | undefined,
  firstName: string | undefined,
  lastName: string | undefined
): Promise<string> {
  if (!token) {
    return [
      '👋 Xush kelibsiz!',
      '',
      'Botdan foydalanish uchun administratordan bog\'lash havolasini so\'rang',
      '(Xodimlar → Telegram bog\'lash).',
    ].join('\n');
  }

  // Bog'lash havolasi qaysi mijozga tegishli — o'sha mijoz nomidan bog'laymiz.
  const { data: tok } = await createAdminClient().from('telegram_link_tokens').select('tenant_id').eq('token', token).maybeSingle();
  const supabase = createAdminClient((tok as { tenant_id: string } | null)?.tenant_id ?? null);

  const { data, error } = await supabase.rpc('link_telegram_user', {
    p_token: token,
    p_chat_id: chatId,
    p_username: username ?? null,
    p_first_name: firstName ?? null,
    p_last_name: lastName ?? null,
  });

  if (error) {
    console.error('link_telegram_user RPC xatosi:', error.message);
    return 'Bog\'lashda kutilmagan xato yuz berdi. Administratorga murojaat qiling.';
  }

  const result = (data as any[])?.[0];
  if (!result?.success) {
    return `❌ ${result?.message ?? 'Bog\'lab bo\'lmadi'}`;
  }

  return `✅ Muvaffaqiyatli bog'landingiz, ${result.employee_full_name}!\n\nBuyruqlar ro'yxati uchun /help yuboring.`;
}

// =====================================================================
// /help
// =====================================================================
function handleHelp(): string {
  return [
    '📋 <b>Mavjud buyruqlar</b>',
    '',
    '/today_sales — Bugungi savdo va foyda',
    '/low_stock — Kam qolgan mahsulotlar',
    '/expiring — Muddati tugashiga yaqin partiyalar',
    '/debts — Qarzdor mijozlar',
    '/cashiers — Bugungi kassalar holati',
    '/orders — So\'nggi buyurtmalar',
  ].join('\n');
}

// =====================================================================
// /today_sales — v_order_profit (reports.ts'dagi getDashboardSummaryAction
// bilan BIR XIL view, bir xil "bugun" filtri)
// =====================================================================
async function handleTodaySales(tenantId: string): Promise<string> {
  const supabase = createAdminClient(tenantId);
  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('v_order_profit')
    .select('revenue, profit, channel')
    .eq('tenant_id', tenantId)
    .gte('created_at', today);

  if (error) return `Xato: ${error.message}`;

  const rows = data ?? [];
  const totalRevenue = rows.reduce((s, r) => s + Number(r.revenue), 0);
  const totalProfit = rows.reduce((s, r) => s + Number(r.profit), 0);

  const byChannel: Record<string, number> = {};
  rows.forEach((r) => {
    byChannel[r.channel] = (byChannel[r.channel] ?? 0) + Number(r.revenue);
  });

  return dailySalesReportTemplate({
    date: today,
    totalRevenue,
    totalProfit,
    orderCount: rows.length,
    byChannel,
  });
}

// =====================================================================
// /low_stock — v_low_stock (warehouse.ts'dagi getLowStockAction bilan
// BIR XIL view)
// =====================================================================
async function handleLowStock(tenantId: string): Promise<string> {
  const supabase = createAdminClient(tenantId);

  const { data, error } = await supabase.from('v_low_stock').select('*').eq('tenant_id', tenantId);
  if (error) return `Xato: ${error.message}`;

  return lowStockTemplate(
    (data ?? []).map((row: any) => ({
      name: row.name_i18n?.uz ?? row.sku,
      sku: row.sku,
      quantity: row.total_quantity,
      minQuantity: row.min_quantity,
    }))
  );
}

// =====================================================================
// /expiring — stock_batches (warehouse.ts'dagi getExpiringBatchesAction
// bilan BIR XIL so'rov: 30 kunlik ostona, remaining_quantity > 0)
// =====================================================================
async function handleExpiring(tenantId: string): Promise<string> {
  const supabase = createAdminClient(tenantId);
  const daysThreshold = 30;

  const { data, error } = await supabase
    .from('stock_batches')
    .select('*, products(sku, name_i18n)')
    .eq('tenant_id', tenantId)
    .not('expiration_date', 'is', null)
    .lte('expiration_date', new Date(Date.now() + daysThreshold * 86400000).toISOString())
    .gt('remaining_quantity', 0)
    .order('expiration_date', { ascending: true });

  if (error) return `Xato: ${error.message}`;

  return expiringBatchTemplate(
    (data ?? []).map((row: any) => ({
      name: row.products?.name_i18n?.uz ?? row.products?.sku,
      sku: row.products?.sku,
      quantity: row.remaining_quantity,
      expirationDate: row.expiration_date,
    }))
  );
}

// =====================================================================
// /debts — customers.total_debt > 0 (reports.ts'dagi
// getCustomerDebtReportAction bilan BIR XIL filtr/tartib)
// =====================================================================
async function handleDebts(tenantId: string): Promise<string> {
  const supabase = createAdminClient(tenantId);

  const { data, error } = await supabase
    .from('customers')
    .select('full_name, phone, total_debt')
    .eq('tenant_id', tenantId)
    .gt('total_debt', 0)
    .order('total_debt', { ascending: false })
    .limit(20);

  if (error) return `Xato: ${error.message}`;

  return customerDebtListTemplate(
    (data ?? []).map((c) => ({
      fullName: c.full_name,
      phone: c.phone,
      totalDebt: Number(c.total_debt),
    }))
  );
}

// =====================================================================
// /cashiers — shifts (reports.ts'dagi getCashierReportAction bilan BIR
// XIL jadval, "bugun" filtri bilan)
// =====================================================================
async function handleCashiers(tenantId: string): Promise<string> {
  const supabase = createAdminClient(tenantId);
  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('shifts')
    .select('status, opening_cash, profiles(full_name), tills(name)')
    .eq('tenant_id', tenantId)
    .gte('started_at', today)
    .order('started_at', { ascending: false });

  if (error) return `Xato: ${error.message}`;

  return cashierStatusListTemplate(
    (data ?? []).map((s: any) => ({
      cashierName: s.profiles?.full_name ?? 'Noma\'lum',
      tillName: s.tills?.name ?? '—',
      status: s.status,
      openingCash: Number(s.opening_cash),
    }))
  );
}

// =====================================================================
// /orders — orders (orders.ts'dagi listOrdersAction bilan BIR XIL
// jadval, so'nggi 10 ta)
// =====================================================================
async function handleOrders(tenantId: string): Promise<string> {
  const supabase = createAdminClient(tenantId);

  const { data, error } = await supabase
    .from('orders')
    .select('order_number, channel, status, total_amount')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) return `Xato: ${error.message}`;

  return recentOrdersListTemplate(
    (data ?? []).map((o) => ({
      orderNumber: o.order_number,
      channel: o.channel,
      status: o.status,
      totalAmount: Number(o.total_amount),
    }))
  );
}

async function handleSuperadminPasswordReset(employeeId: string): Promise<string> {
  const db = createAdminClient();
  const { data: prof } = await db.from('profiles').select('is_superadmin').eq('id', employeeId).maybeSingle();
  if (!(prof as { is_superadmin?: boolean } | null)?.is_superadmin) return "Noma'lum buyruq. Buyruqlar ro'yxati uchun /help yuboring.";
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const password = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  const { error } = await db.auth.admin.updateUserById(employeeId, { password });
  if (error) return `Parolni o'zgartirib bo'lmadi: ${error.message}`;
  return (
    `🔐 <b>Yangi parol tayyor</b>\n\n<code>${password}</code>\n\n` +
    `Kirish: merko.uz/kirish (maxfiy kod) yoki app.merko.uz/login — telefon raqamingiz va shu parol.\n` +
    `Kirgandan keyin bu xabarni o'chirib qo'ying.`
  );
}

// =====================================================================
// DISPETCHER
// =====================================================================
export async function dispatchTelegramCommand(input: {
  chatId: number;
  text: string;
  username?: string;
  firstName?: string;
  lastName?: string;
}): Promise<string> {
  const trimmed = input.text.trim();
  const [commandRaw, ...rest] = trimmed.split(/\s+/);
  const command = commandRaw.toLowerCase();
  const args = rest.join(' ');

  // /start — talab #5/#6'dan MUSTASNO (o'zi bog'lanishni o'rnatadi)
  if (command === '/start') {
    return handleStart(input.chatId, args || undefined, input.username, input.firstName, input.lastName);
  }

  // Buyruq emas, oddiy savol: Merko AI yordamchi javob beradi (savol support chatga ham tushadi)
  if (!trimmed.startsWith('/')) {
    const { askFromTelegram } = await import('@/lib/support/ai-telegram');
    const r = await askFromTelegram(input.chatId, trimmed).catch(() => null);
    if (r) return r;
  }

  // Qolgan BARCHA buyruqlar uchun: avval bog'lanish, keyin rol
  const auth = await resolveTelegramUser(input.chatId);

  if (!auth.linked) {
    return 'Telegram hisobingiz tizimga bog\'lanmagan.';
  }

  // /parol — faqat Merko bosh admini uchun: yangi parol yaratib, shu chatga yuboradi.
  // (Telegram chat egasi tasdiqlangan — parolni unutganda tiklashning xavfsiz yo'li.)
  if (command === '/parol' && 'employeeId' in auth) {
    return handleSuperadminPasswordReset(auth.employeeId);
  }
  if (!auth.hasPermission) {
    return 'Sizda ushbu buyruq uchun ruxsat yo\'q.';
  }

  touchLastSeen(input.chatId);

  const ctx: TelegramCommandContext = {
    chatId: input.chatId,
    employeeId: auth.employeeId,
    fullName: auth.fullName,
    role: auth.role,
  };
  void ctx; // hozircha handlerlar ctx'ni ishlatmaydi (barchasi global ma'lumot), lekin kelajakda (masalan shaxsiylashtirilgan hisobotlar) uchun tayyor

  switch (command) {
    case '/help':
      return handleHelp();
    case '/today_sales':
      return handleTodaySales(auth.tenantId);
    case '/low_stock':
      return handleLowStock(auth.tenantId);
    case '/expiring':
      return handleExpiring(auth.tenantId);
    case '/debts':
      return handleDebts(auth.tenantId);
    case '/cashiers':
      return handleCashiers(auth.tenantId);
    case '/orders':
      return handleOrders(auth.tenantId);
    default:
      return 'Noma\'lum buyruq. Buyruqlar ro\'yxati uchun /help yuboring.';
  }
}

/** Webhook route uchun qulay wrapper — buyruqni bajaradi VA javobni yuboradi. */
/** Xodim uchun Mini App manzili: o'z do'koni domeni + /tg (avtomatik kirish). */
async function staffMiniAppUrl(chatId: number): Promise<string | null> {
  const db = createAdminClient();
  const { data } = await db
    .from('telegram_users')
    .select('profiles!inner(tenant_id)')
    .eq('chat_id', chatId)
    .eq('is_active', true)
    .maybeSingle();
  const tenantId = (data as any)?.profiles?.tenant_id;
  if (!tenantId) return null;
  const { data: t } = await db.from('tenants').select('slug, domains').eq('id', tenantId).maybeSingle();
  if (!t) return null;
  // O'z domeni bo'lsa — o'sha; aks holda umumiy ilova manzili (subdomenlar DNS'ga bog'liq).
  const own = (t as any).domains?.[0];
  if (own) return `https://${own}/tg`;
  return `${appUrl()}/tg`;
}

async function setStaffMenu(chatId: number) {
  const url = await staffMiniAppUrl(chatId);
  if (url) await setMenuButton(chatId, 'Merko', url);
}

export async function handleTelegramUpdate(input: {
  chatId: number;
  text: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  messageId?: number;
}): Promise<void> {
  const text = input.text.trim();

  // Mijoz tugmalari (Bonuslarim / Xaridlarim / Qarzim)
  if (await handleCustomerButton(input.chatId, text)) return;
  // Mijoz ro'yxatdan o'tish bosqichlari (raqam / ism / jins / sana)
  if (await handleCustomerText(input.chatId, text, input.username, input.messageId)) return;

  // Do'kon sahifasidagi savat: /start cart_<token> → (kerak bo'lsa ro'yxatdan o'tish) → Mini App'da rasmiylashtirish
  if (text.startsWith('/start cart_')) {
    const token = text.slice('/start cart_'.length).trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
    const { describeStoreCart, rememberCartForChat, sendStoreCartButton } = await import('@/lib/store-page/cart-handoff');
    const info = token ? await describeStoreCart(token) : null;
    if (!info) {
      await sendTelegramMessage(input.chatId, "Savat havolasi eskirgan. Do'kon sahifasini qayta ochib, savatni yana yuboring.");
      return;
    }
    await rememberCartForChat(input.chatId, token, info.slug);
    const { data: prof } = await createAdminClient().from('tg_profiles').select('step').eq('chat_id', input.chatId).maybeSingle();
    if ((prof as any)?.step === 'done') {
      await sendStoreCartButton(input.chatId, token);
    } else {
      // Avval ro'yxatdan o'tadi — tugagach savat tugmasi avtomatik yuboriladi
      await sendTelegramMessage(input.chatId, `🛒 Savatingiz saqlandi (${info.count} ta · ${info.sum.toLocaleString('ru-RU')} so'm). Rasmiylashtirish uchun avval qisqa ro'yxatdan o'ting.`);
      await startCustomerFlow(input.chatId, input.messageId);
    }
    return;
  }

  // Saytdan ro'yxatdan o'tish: /start su_<token>
  if (text.startsWith('/start su_')) {
    const { startSignupFlow } = await import('./signup');
    await startSignupFlow(input.chatId, text.slice('/start su_'.length).trim());
    return;
  }

  // Havolasiz /start: xodim bo'lmasa — mijoz oqimi.
  if (text === '/start') {
    const auth = await resolveTelegramUser(input.chatId);
    if (!auth.linked) {
      await startCustomerFlow(input.chatId, input.messageId);
      return;
    }
    await setStaffMenu(input.chatId);
    await sendTelegramMessage(input.chatId, "Xush kelibsiz! Pastdagi «Merko» tugmasi orqali tizimni Telegram ichida ochishingiz mumkin.\n\nBuyruqlar: /help");
    return;
  }

  const replyText = await dispatchTelegramCommand(input);
  if (replyText) {
    await sendTelegramMessage(input.chatId, replyText);
  }
  // Xodim havola orqali bog'langach — Mini App tugmasi.
  if (text.startsWith('/start ') && replyText.startsWith('✅')) {
    await setStaffMenu(input.chatId);
  }
}
