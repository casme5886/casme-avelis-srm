import QRCode from 'qrcode';

/** Chek matnlari — doim rus tilida (mijozlar uchun). */
export const RU = {
  address: 'Адрес',
  phone: 'Телефон',
  taxId: 'ИНН/ПИНФЛ',
  date: 'Дата',
  check: 'Чек',
  cashier: 'Кассир',
  customer: 'Клиент',
  sale: 'Продажа',
  totalQty: 'Всего товаров',
  subtotal: 'Подытог',
  discount: 'Скидка',
  total: 'Итого',
  vat: 'В т.ч. НДС',
  sum: 'сум',
  scan: 'Отсканируйте QR-код',
  thanks: 'Спасибо за покупку!',
};

export type ReceiptImageData = {
  company: { name: string | null; address: string | null; phone: string | null; taxId: string | null; legalEntityInfo: string | null; qrContent: string | null; footerText: string | null };
  orderNumber: string;
  date: string;
  cashierName: string;
  customerName?: string | null;
  items: { name: string; quantity: number; price: number; subtotal: number }[];
  subtotal: number;
  discount: number;
  total: number;
  payments: { label: string; amount: number }[];
};

const n = (v: number) => Math.round(v).toLocaleString('ru-RU').replace(/ /g, ' ');

/** Chekni 58 mm termal printer kengligida (576 px) PNG rasmga chizadi — iPhone'da "Ulashish → Chop etish" uchun. */
export async function renderReceiptPng(d: ReceiptImageData): Promise<Blob> {
  const W = 576;
  const P = 24;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = 4000;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, c.height);
  g.fillStyle = '#000';
  g.textBaseline = 'top';
  let y = P;
  const font = (px: number, bold = false) => (g.font = `${bold ? '700' : '400'} ${px}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`);
  const wrap = (text: string, maxW: number) => {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (g.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  };
  const center = (text: string, px: number, bold = false) => {
    font(px, bold);
    for (const l of wrap(text, W - 2 * P)) {
      g.fillText(l, (W - g.measureText(l).width) / 2, y);
      y += px * 1.3;
    }
  };
  const row = (l: string, r: string, px = 22, bold = false) => {
    font(px, bold);
    const rw = g.measureText(r).width;
    const lines = wrap(l, W - 2 * P - rw - 16);
    lines.forEach((line, i) => {
      g.fillText(line, P, y);
      if (i === 0) g.fillText(r, W - P - rw, y);
      y += px * 1.35;
    });
  };
  const dash = () => {
    y += 6;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.moveTo(P, y);
    g.lineTo(W - P, y);
    g.stroke();
    g.setLineDash([]);
    y += 12;
  };

  if (d.company.name) center(d.company.name.toUpperCase(), 40, true);
  if (d.company.legalEntityInfo) center(d.company.legalEntityInfo, 20);
  dash();
  if (d.company.address) row(RU.address, d.company.address);
  if (d.company.phone) row(RU.phone, d.company.phone);
  if (d.company.taxId) row(RU.taxId, d.company.taxId);
  row(RU.date, d.date);
  row(RU.check, d.orderNumber);
  row(RU.cashier, d.cashierName);
  if (d.customerName) row(RU.customer, d.customerName);
  dash();
  center(RU.sale, 30, true);
  y += 4;
  d.items.forEach((it, i) => {
    font(22);
    for (const l of wrap(`${i + 1}. ${it.name}`, W - 2 * P)) {
      g.fillText(l, P, y);
      y += 22 * 1.3;
    }
    row(`${it.quantity.toFixed(3)} × ${n(it.price)}`, n(it.subtotal), 22, false);
    y += 4;
  });
  row(RU.totalQty, String(d.items.reduce((a, i) => a + i.quantity, 0)));
  dash();
  if (d.discount > 0) {
    row(RU.subtotal, n(d.subtotal));
    row(RU.discount, `-${n(d.discount)}`);
    dash();
  }
  d.payments.forEach((p) => row(p.label, n(p.amount)));
  dash();
  row(RU.total, `${n(d.total)} ${RU.sum}`, 32, true);
  row(RU.vat, '0.00', 20);
  y += 16;
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, d.company.qrContent?.trim() || d.orderNumber, { width: 220, margin: 0 });
  g.drawImage(qr, (W - 220) / 2, y);
  y += 232;
  center(RU.scan, 20);
  y += 6;
  center(d.company.footerText || RU.thanks, 20);
  y += P;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = Math.ceil(y);
  out.getContext('2d')!.drawImage(c, 0, 0);
  return await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('chek'))), 'image/png'));
}

/** iPhone/iPad (ayniqsa bosh ekrandagi ilova) — window.print() u yerda ishlamaydi. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
