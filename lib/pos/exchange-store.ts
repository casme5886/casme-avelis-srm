/** Kassadagi qaytarish/almashtirish tanlovi (sotuvdan tanlangan mahsulotlar) — sessionStorage'da. */
export type ExchangeLine = {
  orderItemId: string;
  productId: string;
  parentId?: string | null;
  name: string;
  price: number;
  quantity: number;
  max: number;
  sku?: string | null;
  barcode?: string | null;
};
export type ExchangeSelection = { orderId: string; orderNumber: string; items: ExchangeLine[] };

const KEY = 'merko:pos-exchange';
export const EXCHANGE_EVT = 'merko:pos-exchange-changed';

export function readExchange(): ExchangeSelection | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as ExchangeSelection;
    return v && Array.isArray(v.items) && v.items.length ? v : null;
  } catch {
    return null;
  }
}

export function writeExchange(v: ExchangeSelection | null) {
  try {
    if (v && v.items.length) sessionStorage.setItem(KEY, JSON.stringify(v));
    else sessionStorage.removeItem(KEY);
  } catch {}
  try {
    window.dispatchEvent(new Event(EXCHANGE_EVT));
  } catch {}
}
