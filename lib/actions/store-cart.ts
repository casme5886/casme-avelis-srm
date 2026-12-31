'use server';

import { storeBySlug } from '@/lib/store-page/public';
import { loadStoreCart, saveStoreCart, type HandoffLine } from '@/lib/store-page/cart-handoff';
import { getBotUsername } from '@/lib/telegram/bot-info';

/** Do'kon sahifasidagi savat → Telegram bot havolasi (t.me/<bot>?start=cart_<token>). */
export async function startStoreCheckoutAction(slug: string, lines: HandoffLine[]): Promise<{ url: string } | { error: string }> {
  if (!/^[a-z0-9-]{1,63}$/.test(slug)) return { error: "Do'kon topilmadi" };
  const st = await storeBySlug(slug);
  if (!st || !st.online) return { error: "Bu do'kon hozircha onlayn buyurtma qabul qilmaydi" };
  const { shopConfig } = await import('@/lib/shop-orders/server');
  if (!(await shopConfig(st.tenantId))) return { error: "Bu do'kon hozircha onlayn buyurtma qabul qilmaydi" };
  const bot = await getBotUsername();
  if (!bot) return { error: 'Telegram bot sozlanmagan' };
  const token = await saveStoreCart(slug, Array.isArray(lines) ? lines : []);
  if (!token) return { error: "Savat bo'sh" };
  return { url: `https://t.me/${bot}?start=cart_${token}` };
}

/** Mini App: havoladagi savatni olish (mijoz qurilmasiga yoziladi). */
export async function loadStoreCartAction(token: string) {
  return loadStoreCart(String(token ?? ''));
}
