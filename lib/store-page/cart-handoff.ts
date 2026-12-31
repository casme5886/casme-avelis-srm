import 'server-only';
import { randomBytes } from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import type { PublicProduct } from '@/lib/store-page/public';

export type HandoffLine = { p: PublicProduct; qty: number };

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
function newToken(n = 12) {
  const b = randomBytes(n);
  let s = '';
  for (let i = 0; i < n; i++) s += ALPHA[b[i] % ALPHA.length];
  return s;
}

const db = () => createAdminClient() as any;

/** Savatni saqlab, qisqa token qaytaradi (7 kun amal qiladi). Narx/qoldiq buyurtmada qayta tekshiriladi. */
export async function saveStoreCart(slug: string, lines: HandoffLine[]): Promise<{ token: string } | { error: string }> {
  const clean = lines
    .filter((l) => l && l.p && /^[0-9a-f-]{36}$/i.test(String(l.p.id)) && Number(l.qty) > 0)
    .slice(0, 60)
    .map((l) => ({
      p: {
        id: String(l.p.id),
        name: String(l.p.name ?? '').slice(0, 200),
        price: Math.max(0, Number(l.p.price) || 0),
        qty: Math.max(0, Number(l.p.qty) || 0),
        image: typeof l.p.image === 'string' && /^https:\/\//.test(l.p.image) ? l.p.image.slice(0, 500) : null,
        category: null,
      },
      qty: Math.min(999, Math.floor(Number(l.qty))),
    }));
  if (!clean.length) return { error: "Savat bo'sh" };
  const token = newToken();
  const { error } = await db().from('store_cart_handoffs').insert({ token, slug, items: clean });
  if (error) {
    console.error('[store-cart] save failed', error.message);
    return { error: 'Savatni saqlab bo‘lmadi — birozdan keyin qayta urinib ko‘ring' };
  }
  // Eski havolalarni vaqti-vaqti bilan tozalash
  if (Math.random() < 0.05) {
    await db().from('store_cart_handoffs').delete().lt('created_at', new Date(Date.now() - 7 * 86400_000).toISOString());
  }
  return { token };
}

export async function loadStoreCart(token: string): Promise<{ slug: string; lines: HandoffLine[] } | null> {
  if (!/^[A-Za-z0-9]{8,24}$/.test(token)) return null;
  const { data } = await db()
    .from('store_cart_handoffs')
    .select('slug, items, created_at')
    .eq('token', token)
    .maybeSingle();
  if (!data) return null;
  if (Date.now() - new Date(data.created_at).getTime() > 7 * 86400_000) return null;
  return { slug: data.slug as string, lines: (data.items ?? []) as HandoffLine[] };
}

export async function describeStoreCart(token: string) {
  const c = await loadStoreCart(token);
  if (!c) return null;
  const { storeBySlug } = await import('@/lib/store-page/public');
  const st = await storeBySlug(c.slug);
  return {
    slug: c.slug,
    store: st?.name ?? c.slug,
    count: c.lines.reduce((a, l) => a + l.qty, 0),
    sum: c.lines.reduce((a, l) => a + l.p.price * l.qty, 0),
  };
}

/** Botda «Savatingiz tayyor» xabari va Mini App tugmasi. */
export async function sendStoreCartButton(chatId: number, token: string) {
  const info = await describeStoreCart(token);
  if (!info) return false;
  const { sendTelegramMessage } = await import('@/lib/telegram/client');
  const { appUrl } = await import('@/lib/config/app-url');
  await sendTelegramMessage(
    chatId,
    `🛒 <b>${info.store.replace(/[<>&]/g, '')}</b>\nSavatingiz tayyor: ${info.count} ta mahsulot · ${info.sum.toLocaleString('ru-RU')} so'm\n\nRasmiylashtirish uchun pastdagi tugmani bosing.`,
    { replyMarkup: { inline_keyboard: [[{ text: '🛒 Rasmiylashtirish', style: 'primary', web_app: { url: `${appUrl()}/c?tab=stores&cart=${token}` } }]] } }
  );
  return true;
}

/** Mijoz qaysi do'kon sahifasidan kelganini va kutilayotgan savatni eslab qoladi. */
export async function rememberCartForChat(chatId: number, token: string, slug: string) {
  await db()
    .from('tg_profiles')
    .upsert({ chat_id: chatId, pending_cart: token, origin_store: slug, updated_at: new Date().toISOString() }, { onConflict: 'chat_id' });
}
