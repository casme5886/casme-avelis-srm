import 'server-only';

/**
 * Barcha Telegram xabar matnlari shu yerda — bitta markaziy joy,
 * formatlash mantig'i boshqa hech qayerda takrorlanmaydi.
 *
 * Telegram HTML parse-mode qo'llab-quvvatlaydigan teglar: <b>, <i>,
 * <u>, <s>, <code>, <pre>, <a href="">. Boshqa hamma narsa (dinamik
 * matn — mahsulot/mijoz nomi) ESCAPE qilinishi SHART, aks holda
 * foydalanuvchi kiritgan `<`/`&` belgilar Telegram tomonidan noto'g'ri
 * teg sifatida talqin qilinib, xabar yuborilmay qolishi mumkin.
 */
export function escapeHtml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('uz-UZ')} so'm`;
}

export function formatDate(dateISO: string): string {
  return new Date(dateISO).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' });
}
export function newOrderTemplate(data: {
  orderNumber: string;
  channel: string;
  totalAmount: number;
  itemCount: number;
  customerName?: string | null;
}): string {
  const channelLabel = { casme: 'Casme', avelis: 'Avelis', offline: 'Offline' }[data.channel] ?? data.channel;

  return [
    `🛒 <b>Yangi buyurtma — ${channelLabel}</b>`,
    ``,
    `Raqam: <code>${escapeHtml(data.orderNumber)}</code>`,
    data.customerName ? `Mijoz: ${escapeHtml(data.customerName)}` : null,
    `Mahsulotlar: ${data.itemCount} ta`,
    `Summa: <b>${formatMoney(data.totalAmount)}</b>`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

// =====================================================================
// 2. KAM QOLGAN MAHSULOTLAR
// =====================================================================
export function lowStockTemplate(
  items: { name: string; sku: string; quantity: number; minQuantity: number }[]
): string {
  const lines = items
    .slice(0, 20) // xabar juda uzun bo'lib ketmasligi uchun cheklov
    .map(
      (item) =>
        `• ${escapeHtml(item.name)} (<code>${escapeHtml(item.sku)}</code>) — ${item.quantity}/${item.minQuantity}`
    );

  const more = items.length > 20 ? `\n\n<i>... va yana ${items.length - 20} ta mahsulot</i>` : '';

  return [`⚠️ <b>Kam qolgan mahsulotlar (${items.length} ta)</b>`, ``, ...lines].join('\n') + more;
}

// =====================================================================
// 3. MUDDATI TUGASHIGA YAQIN QOLGAN PARTIYALAR
// =====================================================================
export function expiringBatchTemplate(
  items: { name: string; sku: string; quantity: number; expirationDate: string }[]
): string {
  const lines = items
    .slice(0, 20)
    .map((item) => {
      const daysLeft = Math.ceil(
        (new Date(item.expirationDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      return `• ${escapeHtml(item.name)} (<code>${escapeHtml(item.sku)}</code>) — ${item.quantity} dona, ${daysLeft} kun qoldi (${formatDate(item.expirationDate)})`;
    });

  const more = items.length > 20 ? `\n\n<i>... va yana ${items.length - 20} ta partiya</i>` : '';

  return [`⏳ <b>Muddati tugashiga yaqin (${items.length} ta)</b>`, ``, ...lines].join('\n') + more;
}

// =====================================================================
// 4. KASSA SMENASI YOPILGANDA HISOBOT
// =====================================================================
export function cashShiftReportTemplate(data: {
  cashierName: string;
  tillName: string;
  openingCash: number;
  closingCash: number;
  expectedCash: number;
  difference: number;
}): string {
  const diffLabel =
    data.difference === 0
      ? '✅ Farq yo\'q'
      : data.difference > 0
        ? `📈 Ortiqcha: ${formatMoney(data.difference)}`
        : `📉 Kamomad: ${formatMoney(Math.abs(data.difference))}`;

  return [
    `💰 <b>Smena yopildi — ${escapeHtml(data.tillName)}</b>`,
    ``,
    `Kassir: ${escapeHtml(data.cashierName)}`,
    `Boshlang'ich: ${formatMoney(data.openingCash)}`,
    `Yopilish (haqiqiy): ${formatMoney(data.closingCash)}`,
    `Kutilgan: ${formatMoney(data.expectedCash)}`,
    diffLabel,
  ].join('\n');
}

// =====================================================================
// 5. KUNLIK SAVDO HISOBOTI
// =====================================================================
export function dailySalesReportTemplate(data: {
  date: string;
  totalRevenue: number;
  totalProfit: number;
  orderCount: number;
  byChannel: Record<string, number>;
}): string {
  const channelLines = Object.entries(data.byChannel).map(
    ([channel, revenue]) => `  • ${escapeHtml(channel)}: ${formatMoney(revenue)}`
  );

  return [
    `📊 <b>Kunlik savdo hisoboti — ${formatDate(data.date)}</b>`,
    ``,
    `Buyurtmalar: ${data.orderCount} ta`,
    `Jami daromad: <b>${formatMoney(data.totalRevenue)}</b>`,
    `Sof foyda: <b>${formatMoney(data.totalProfit)}</b>`,
    ``,
    `Kanal bo'yicha:`,
    ...channelLines,
  ].join('\n');
}

// =====================================================================
// 6. MUDDATI O'TGAN QARZDORLAR ESLATMASI
// =====================================================================
export function debtReminderTemplate(
  debts: { customerName: string; phone: string; amount: number; daysOverdue: number }[]
): string {
  const totalAmount = debts.reduce((sum, d) => sum + d.amount, 0);

  const lines = debts
    .slice(0, 20)
    .map(
      (d) =>
        `• ${escapeHtml(d.customerName)} (${escapeHtml(d.phone)}) — ${formatMoney(d.amount)}, ${d.daysOverdue} kun kechikkan`
    );

  const more = debts.length > 20 ? `\n\n<i>... va yana ${debts.length - 20} ta mijoz</i>` : '';

  return (
    [
      `🔴 <b>Muddati o'tgan qarzdorlar (${debts.length} ta)</b>`,
      `Jami qarz: <b>${formatMoney(totalAmount)}</b>`,
      ``,
      ...lines,
    ].join('\n') + more
  );
}

// =====================================================================
// 7. /debts BUYRUG'I — qarzdor mijozlar ro'yxati (bot on-demand so'rovi)
//    ESLATMA: sxemada qarzning "muddati" (due_date) kuzatilmaydi —
//    faqat joriy qarz summasi (customers.total_debt). Shuning uchun
//    debtReminderTemplate() (kunlik cron uchun, "kechikkan kunlar"
//    bilan) o'rniga soddaroq, mavjud ma'lumotga mos shablon.
// =====================================================================
export function customerDebtListTemplate(
  customers: { fullName: string; phone: string | null; totalDebt: number }[]
): string {
  if (customers.length === 0) {
    return '✅ Hozircha qarzdor mijozlar yo\'q.';
  }

  const totalAmount = customers.reduce((sum, c) => sum + c.totalDebt, 0);
  const lines = customers
    .slice(0, 20)
    .map(
      (c) =>
        `• ${escapeHtml(c.fullName)}${c.phone ? ` (${escapeHtml(c.phone)})` : ''} — ${formatMoney(c.totalDebt)}`
    );
  const more = customers.length > 20 ? `\n\n<i>... va yana ${customers.length - 20} ta mijoz</i>` : '';

  return (
    [`💳 <b>Qarzdor mijozlar (${customers.length} ta)</b>`, `Jami: <b>${formatMoney(totalAmount)}</b>`, ``, ...lines].join(
      '\n'
    ) + more
  );
}

// =====================================================================
// 8. /cashiers BUYRUG'I — bugungi smenalar holati
// =====================================================================
export function cashierStatusListTemplate(
  shifts: { cashierName: string; tillName: string; status: string; openingCash: number }[]
): string {
  if (shifts.length === 0) {
    return 'Bugun hali hech qanday smena ochilmagan.';
  }

  const lines = shifts.map((s) => {
    const statusLabel = s.status === 'open' ? '🟢 Ochiq' : '⚪️ Yopilgan';
    return `• ${escapeHtml(s.cashierName)} (${escapeHtml(s.tillName)}) — ${statusLabel}, boshlang'ich: ${formatMoney(s.openingCash)}`;
  });

  return [`👤 <b>Bugungi smenalar (${shifts.length} ta)</b>`, ``, ...lines].join('\n');
}

// =====================================================================
// 9. /orders BUYRUG'I — so'nggi buyurtmalar
// =====================================================================
export function recentOrdersListTemplate(
  orders: { orderNumber: string; channel: string; status: string; totalAmount: number }[]
): string {
  if (orders.length === 0) {
    return 'Hozircha buyurtmalar yo\'q.';
  }

  const lines = orders.map(
    (o) =>
      `• <code>${escapeHtml(o.orderNumber)}</code> (${escapeHtml(o.channel)}) — ${escapeHtml(o.status)}, ${formatMoney(o.totalAmount)}`
  );

  return [`📦 <b>So'nggi buyurtmalar (${orders.length} ta)</b>`, ``, ...lines].join('\n');
}

