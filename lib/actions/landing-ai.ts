'use server';

import { headers } from 'next/headers';
import { aiChat, aiConfigured } from '@/lib/ai/client';
import { MERKO_GUIDE } from '@/lib/ai/merko-guide';
import { submitLeadAction } from '@/lib/actions/leads';

// merko.uz saytidagi chat: yangi mijozlar (lidlar) savoliga AI javob beradi va ariza qoldirishga yordam beradi.
// Ochiq (tizimga kirmagan) foydalanuvchi — shuning uchun IP bo'yicha cheklov va faqat umumiy ma'lumot.
const hits = new Map<string, { hour: number; n: number }>();
const LIMIT = 30; // bitta IP soatiga

export async function askLandingAiAction(history: { role: 'user' | 'assistant'; content: string }[]): Promise<{ answer?: string; wantsLead?: boolean; error?: string }> {
  if (!aiConfigured()) return { error: 'AI hozircha ishlamayapti — ariza qoldiring, o‘zimiz bog‘lanamiz' };
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'x';
  const hour = Math.floor(Date.now() / 3600_000);
  const h = hits.get(ip);
  const n = h && h.hour === hour ? h.n : 0;
  if (n >= LIMIT) return { error: 'Savollar ko‘payib ketdi — ariza qoldiring, operatorimiz qo‘ng‘iroq qiladi' };
  hits.set(ip, { hour, n: n + 1 });
  const msgs = (Array.isArray(history) ? history : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { error: 'Savol bo‘sh' };
  try {
    const raw = await aiChat(
      [
        {
          role: 'system',
          content:
            "Sen merko.uz saytidagi Merko maslahatchisisan. Yozayotgan odam — Merko'dan hali foydalanmayotgan do'kon egasi (potensial mijoz).\n" +
            "Vazifa: Merko imkoniyatlari, tariflar, 3 oylik bepul sinov, Billz'dan ko'chish haqida qisqa, samimiy, ishonchli javob berish va ariza qoldirishga undash.\n" +
            "Faqat QO'LLANMA ma'lumotiga tayan, to'qib chiqarma; bilmasang — «operatorimiz aniq aytib beradi» de. Javob foydalanuvchi tilida, 2-5 gap.\n" +
            "Mijoz qiziqsa, narx so'rasa yoki ulanmoqchi bo'lsa — javob oxirida alohida qatorda faqat [[LEAD]] yoz (sayt ariza formasini ochadi).\n" +
            "Telefon raqam, karta, parol so'rama — forma o'zi so'raydi.\n\nQO'LLANMA:\n" + MERKO_GUIDE,
        },
        ...msgs,
      ],
      { maxTokens: 1200, temperature: 0.3 },
    );
    const wantsLead = raw.includes('[[LEAD]]');
    return { answer: raw.split('[[LEAD]]').join('').trim() || 'Batafsil ma’lumot uchun ariza qoldiring — operatorimiz bog‘lanadi.', wantsLead };
  } catch {
    return { error: 'AI javob bermadi — qayta urinib ko‘ring yoki ariza qoldiring' };
  }
}

/** Chat ichidan ariza: ism + telefon, suhbatning qisqa mazmuni bilan. */
export async function landingChatLeadAction(input: { name: string; phone: string; summary: string }) {
  return submitLeadAction({ name: input.name, phone: input.phone, business: `Sayt chati: ${String(input.summary ?? '').slice(0, 80)}` });
}
