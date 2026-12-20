'use server';

import { getCurrentUser } from '@/lib/auth/get-current-user';
import { aiChat, aiConfigured, type AiMsg } from '@/lib/ai/client';
import { MERKO_GUIDE } from '@/lib/ai/merko-guide';
import { learnedText, logAiQuestion } from '@/lib/support/ai-support';

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 60); // bitta biznes uchun kuniga savollar
const usage = new Map<string, { day: string; n: number }>();

const ROLE_UZ: Record<string, string> = { admin: 'admin', menejer: 'menejer', kassir: 'kassir', omborchi: 'omborchi', operator: 'operator' };

export async function aiAssistantEnabled(): Promise<boolean> {
  return aiConfigured();
}

const OPERATOR_TAG = '[[OPERATOR]]';

export async function askMerkoAiAction(history: { role: 'user' | 'assistant'; content: string }[]): Promise<{ ok: true; answer: string; escalate: boolean } | { ok: false; error: string }> {
  const me = await getCurrentUser();
  if (!me) return { ok: false, error: 'Avval tizimga kiring' };
  if (!aiConfigured()) return { ok: false, error: 'AI yordamchi hali ulanmagan' };

  const msgs = (Array.isArray(history) ? history : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { ok: false, error: 'Savol bo‘sh' };

  const day = new Date().toISOString().slice(0, 10);
  const k = String(me.tenantId ?? me.id);
  const u = usage.get(k);
  const n = u && u.day === day ? u.n : 0;
  if (n >= DAILY_LIMIT) return { ok: false, error: 'Bugungi AI savollar limiti tugadi. Qo‘llab-quvvatlash chatiga yozing.' };
  usage.set(k, { day, n: n + 1 });

  const system: AiMsg = {
    role: 'system',
    content:
      'Sen — Merko tizimining yordamchisisan. Foydalanuvchi Merko’dan foydalanayotgan do‘kon xodimi.\n' +
      `Foydalanuvchi roli: ${ROLE_UZ[String(me.role)] ?? me.role}.\n` +
      'Qoidalar:\n' +
      '- Faqat quyidagi QO‘LLANMA asosida javob ber. Qo‘llanmada yo‘q narsani to‘qib chiqarma; bilmasang ochiq ayt va qo‘llab-quvvatlash chatiga yozishni taklif qil: [Qo‘llab-quvvatlash](/help/support).\n' +
      '- Foydalanuvchi qaysi tilda yozsa, o‘sha tilda javob ber (odatda o‘zbek lotin).\n' +
      '- Qisqa va aniq: qadamlarni raqamlab yoz. Bo‘limga havola qo‘y: [Bo‘lim nomi](/yo‘l), masalan [Mahsulotlar](/products).\n' +
      '- Agar bo‘lim foydalanuvchi rolida yo‘q bo‘lsa, buni ayt (masalan «bu admin uchun»).\n' +
      '- Parol, kalit, bank ma’lumotlari so‘ralmaydi va berilmaydi. Merko’dan tashqari mavzularga qisqa rad javobi ber.\n' +
      `- Javobni qo‘llanmadan topa olmasang, foydalanuvchi xato/nosozlik, to‘lov, obuna, ma’lumot yo‘qolishi haqida yozsa yoki odam bilan gaplashmoqchi bo‘lsa — qisqa javob ber va oxirida alohida qatorda faqat ${OPERATOR_TAG} yoz. Boshqa holatda bu belgini yozma.\n\n` +
      'QO‘LLANMA:\n' +
      MERKO_GUIDE +
      (await learnedText()),
  };

  try {
    const raw = await aiChat([system, ...msgs]);
    if (!raw) return { ok: false, error: 'AI javob bermadi, qayta urinib ko‘ring' };
    const escalate = raw.includes(OPERATOR_TAG);
    const answer = raw.split(OPERATOR_TAG).join('').trim() || 'Bu savol bo‘yicha operatorimiz yordam beradi.';
    void logAiQuestion({ tenant_id: me.tenantId ?? null, user_id: me.id ?? null, role: String(me.role ?? ''), question: msgs[msgs.length - 1].content, answer, escalated: escalate });
    return { ok: true, answer, escalate };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'AI xato' };
  }
}

/** AI hal qila olmagan savolni suhbati bilan birga operator chatiga yuboradi (superadminlarga Telegram xabari ham ketadi). */
export async function escalateAiChatAction(history: { role: 'user' | 'assistant'; content: string }[]): Promise<{ error?: string }> {
  const me = await getCurrentUser();
  if (!me) return { error: 'Avval tizimga kiring' };
  const msgs = (Array.isArray(history) ? history : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-8);
  if (!msgs.some((m) => m.role === 'user')) return { error: 'Suhbat bo‘sh' };
  const lines = msgs.map((m) => `${m.role === 'user' ? '👤' : '🤖'} ${m.content.trim().slice(0, 600)}`);
  let body = '🤖 AI yordamchi hal qila olmadi — operator yordami kerak.\n\n' + lines.join('\n\n');
  if (body.length > 3900) body = body.slice(0, 3900) + '…';
  const { sendMyChatAction } = await import('@/lib/actions/support-chat');
  return sendMyChatAction(body);
}
