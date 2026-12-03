'use server';

import { headers } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { getBotUsername } from '@/lib/telegram/bot-info';

const recent = new Map<string, number>();

/**
 * Saytdagi "14 kun bepul sinash": ma'lumot saqlanadi va Telegram havolasi
 * qaytariladi. Hisob bot orqali raqam tasdiqlangach ochiladi.
 */
export async function startSignupAction(input: {
  name: string;
  phone: string;
  business: string;
  businessType?: string;
  plan?: string;
  website?: string;
}): Promise<{ link?: string; error?: string }> {
  if (input.website) return { error: 'Xato' };
  const name = (input.name || '').trim().slice(0, 80);
  const business = (input.business || '').trim().slice(0, 80);
  const digits = (input.phone || '').replace(/\D/g, '');
  if (name.length < 2) return { error: 'Ismingizni yozing' };
  if (business.length < 2) return { error: "Do'koningiz nomini yozing" };
  if (digits.length < 9 || digits.length > 15) return { error: "Telefon raqamini to'g'ri yozing" };
  const phone = digits.length === 9 ? '+998' + digits : '+' + digits;

  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'x';
  const hits = (recent.get(ip) ?? 0) + 1;
  recent.set(ip, hits);
  setTimeout(() => recent.set(ip, Math.max((recent.get(ip) ?? 1) - 1, 0)), 3600_000);
  if (hits > 5) return { error: "Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring." };

  const bot = await getBotUsername();
  if (!bot) return { error: "Hozir ro'yxatdan o'tish ishlamayapti. Iltimos, qo'ng'iroq qiling." };

  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => abc[b % abc.length]).join('');
  const db = createAdminClient();
  const { error } = await db.from('signups').insert({
    token,
    name,
    phone,
    business,
    business_type: input.businessType?.trim().slice(0, 60) || null,
    plan: input.plan?.trim().slice(0, 20) || null,
  });
  if (error) {
    console.error('[signup]', error.message);
    return { error: "Hozir ro'yxatdan o'tish ishlamayapti. Iltimos, qo'ng'iroq qiling." };
  }
  await db.from('leads').insert({
    name,
    phone,
    business,
    business_type: input.businessType || null,
    plan: input.plan || null,
    source: 'signup',
  });
  return { link: `https://t.me/${bot}?start=su_${token}` };
}
