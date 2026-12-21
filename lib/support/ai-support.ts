import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { aiChat, aiConfigured } from '@/lib/ai/client';
import { MERKO_GUIDE } from '@/lib/ai/merko-guide';

// =====================================================================
// 🛟 Merko support agenti
// - Biznes support chatga yozsa: AI qo'llanma bo'yicha "qanday qilinadi" savolini darhol javoblaydi
//   (support_ai_auto yoqilgan bo'lsa), qolganiga javob loyihasini tayyorlaydi — operator tasdiqlaydi.
// - Operator javoblari namuna sifatida yig'iladi; AI Agent Markazi ulardan umumiy bilim taklif qiladi,
//   Sardor tasdiqlagan bilimlar (ai_support_learned) AI yordamchi va loyihalarga qo'shiladi.
// =====================================================================

export type SupportDraft = { for_msg_id: string; text: string; note: string; created_at: string; skipped?: boolean };
export type SupportExample = { id: string; tenant_id: string; q: string; a: string; at: string };

const db = () => createAdminClient();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await db().from('platform_settings').select('value').eq('key', key).maybeSingle();
  return ((data as any)?.value as T) ?? fallback;
}
export async function setSetting(key: string, value: unknown) {
  await db().from('platform_settings').upsert({ key, value: value as any, updated_at: new Date().toISOString() } as any);
}
async function delSetting(key: string) {
  await db().from('platform_settings').delete().eq('key', key);
}

/** Tasdiqlangan qo'shimcha bilimlar (AI yordamchi va support loyihalari uchun). */
export async function learnedText(): Promise<string> {
  const list = await getSetting<string[]>('ai_support_learned', []);
  return list.length ? `\n\n## Qo'shimcha bilimlar (Merko jamoasi tasdiqlagan)\n${list.map((l) => '- ' + l).join('\n')}` : '';
}

export async function logAiQuestion(row: { tenant_id: string | null; user_id: string | null; role: string | null; question: string; answer: string; escalated: boolean }) {
  try {
    await db().from('support_ai_log').insert({ ...row, question: row.question.slice(0, 2000), answer: row.answer.slice(0, 4000) } as any);
  } catch {
    /* jurnal yozilmasa ham javob beriladi */
  }
}

type Msg = { id: string; from_merko: boolean; author_name: string | null; body: string; created_at: string };

export async function tenantMessages(tenantId: string, limit = 14): Promise<Msg[]> {
  const { data: ts } = await db().from('support_tickets').select('id').eq('tenant_id', tenantId);
  const ids = ((ts ?? []) as any[]).map((t) => t.id);
  if (!ids.length) return [];
  const { data } = await db().from('support_messages').select('id, from_merko, author_name, body, created_at').in('ticket_id', ids).order('created_at', { ascending: false }).limit(limit);
  return ((data ?? []) as Msg[]).reverse();
}
/** Oxirgi Merko javobidan keyingi biznes xabarlari. */
export function waitingOf(msgs: Msg[]): Msg[] {
  const out: Msg[] = [];
  for (let i = msgs.length - 1; i >= 0 && !msgs[i].from_merko; i--) out.unshift(msgs[i]);
  return out;
}

const esc = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Merko nomidan chatga xabar yozadi (operator, AI yoki AI Agent Markazi orqali tasdiqlangan). */
export async function sendAsMerko(tenantId: string, text: string, author = 'Merko', authorId: string | null = null, opts: { keepDraft?: boolean; notify?: boolean } = {}) {
  const body = String(text ?? '').trim().slice(0, 4000);
  if (!body) throw new Error("Xabar bo'sh");
  const { data: t } = await db().from('support_tickets').select('id').eq('tenant_id', tenantId).neq('status', 'resolved').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  let ticketId = (t as any)?.id as string | undefined;
  if (!ticketId) {
    const { data: n, error } = await db().from('support_tickets').insert({ tenant_id: tenantId, created_by: authorId, author_name: author, subject: 'Merko jamoasi bilan suhbat', status: 'new', last_from: 'merko' } as any).select('id').single();
    if (error || !n) throw new Error(error?.message ?? 'Suhbat ochilmadi');
    ticketId = (n as any).id;
  }
  await db().from('support_messages').insert({ ticket_id: ticketId, from_merko: true, author_name: author, body } as any);
  await db().from('support_tickets').update({ status: 'open', last_from: 'merko', updated_at: new Date().toISOString() } as any).eq('id', ticketId!);
  if (!opts.keepDraft) await delSetting(`support_draft:${tenantId}`);
  if (opts.notify === false) return;
  const { notifyAdmins } = await import('@/lib/telegram/notify');
  await notifyAdmins(`💬 <b>${esc(author)}</b>: ${esc(body.slice(0, 800))}\n\nJavob berish: Yordam → Merko bilan chat`, { tenantId, relatedType: 'support' } as any).catch(() => null);
}

/** Operator javobini namuna sifatida saqlaydi (AI Agent Markazi undan umumiy bilim taklif qiladi). */
export async function recordExample(tenantId: string, waiting: Msg[], answer: string) {
  const q = waiting.map((m) => m.body).join('\n').trim();
  if (!q || !answer.trim()) return;
  const list = await getSetting<SupportExample[]>('ai_support_examples', []);
  list.push({ id: randomBytes(6).toString('hex'), tenant_id: tenantId, q: q.slice(0, 1500), a: answer.slice(0, 1500), at: new Date().toISOString() });
  await setSetting('ai_support_examples', list.slice(-100));
}

function parseJson(raw: string): any {
  const m = raw.match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
}

export const AI_AUTHOR = 'Merko AI';
const isHuman = (m: Msg) => m.from_merko && m.author_name !== AI_AUTHOR;
/** Oxirgi operator (odam) javobidan keyingi biznes xabarlari — AI javoblari hisobga olinmaydi. */
export function waitingForHuman(msgs: Msg[]): Msg[] {
  let i = msgs.length - 1;
  while (i >= 0 && !isHuman(msgs[i])) i--;
  return msgs.slice(i + 1).filter((m) => !m.from_merko);
}

/**
 * Biznes chatga yozganda: AI DARHOL javob beradi (salom, "savolim bor", qanday qilinadi va h.k.).
 * Operator kerak bo'lgan masalada (xato, to'lov, obuna, shikoyat, qo'llanmada yo'q) — AI qisqa javob berib,
 * operator qo'shilishini aytadi; operator uchun to'liq javob loyihasi tayyorlanadi.
 * Operator so'nggi 20 daqiqada yozishgan bo'lsa — AI aralashmaydi, faqat loyiha tayyorlaydi.
 */
export async function onTenantMessage(tenantId: string, opts: { escalated?: boolean } = {}) {
  const msgs = await tenantMessages(tenantId);
  const waiting = waitingOf(msgs);
  if (!waiting.length) return;
  try {
    if (!aiConfigured()) throw new Error('AI_API_KEY sozlanmagan');
    await aiReply(tenantId, msgs, waiting, opts);
  } catch (e) {
    // AI ishlamasa ham biznes javobsiz qolmasin: qabul qilindi xabari (30 daqiqada bir marta) + operatorga loyiha
    console.error('[support-ai]', e instanceof Error ? e.message : e);
    const lastHuman = [...msgs].reverse().find(isHuman);
    const operatorActive = !!lastHuman && Date.now() - new Date(lastHuman.created_at).getTime() < 20 * 60_000;
    const recentFallback = msgs.some((m) => m.author_name === AI_AUTHOR && m.body.startsWith('Xabaringiz qabul qilindi') && Date.now() - new Date(m.created_at).getTime() < 30 * 60_000);
    if ((await getSetting<boolean>('support_ai_auto', true)) && !operatorActive && !recentFallback) {
      await sendAsMerko(tenantId, 'Xabaringiz qabul qilindi ✅ Operatorimiz tez orada javob beradi.', AI_AUTHOR, null, { keepDraft: true, notify: false });
    }
  }
}

async function aiReply(tenantId: string, msgs: Msg[], waiting: Msg[], opts: { escalated?: boolean }) {
  const last = waiting[waiting.length - 1];
  const { data: tn } = await db().from('tenants').select('name').eq('id', tenantId).maybeSingle();
  const tenantName = (tn as any)?.name ?? '';
  const history = msgs.slice(-12).map((m) => `${m.from_merko ? (m.author_name === AI_AUTHOR ? 'Merko AI' : 'Merko operator') : 'Biznes'}: ${m.body.slice(0, 1200)}`).join('\n');
  const raw = await aiChat(
    [
      {
        role: 'system',
        content:
          "Sen Merko qo'llab-quvvatlash chatidagi AI yordamchisan. Biznes (Merko mijozi) chatga yozdi — unga DARHOL, samimiy javob ber.\n" +
          "Faqat QO'LLANMA va qo'shimcha bilimlarga tayan, to'qib chiqarma. Javob biznes yozgan tilda, qisqa, kerak bo'lsa qadamlarni raqamlab, bo'limga havola qo'y: [Mahsulotlar](/products).\n" +
          '- Salomlashsa yoki «savolim bor» desa — samimiy javob ber va savolini yozishini so‘ra.\n' +
          '- Merko’dan foydalanish (bo‘lim qayerda, qanday qilinadi) — qo‘llanmadan to‘liq javob ber, needs_operator=false.\n' +
          '- Xato/nosozlik, to‘lov, obuna, tarif o‘zgartirish, ma’lumot yo‘qolishi, shikoyat, taklif yoki qo‘llanmada javob yo‘q bo‘lsa: needs_operator=true; ' +
          'reply_now da qisqa javob ber (bilganingni ayt, kerak bo‘lsa aniqlashtiruvchi savol: qaysi bo‘lim, nima chiqdi, skrinshot) va «operatorimiz ham ko‘rib chiqadi» de. ' +
          'operator_draft — operator uchun to‘liq javob loyihasi.\n' +
          '- Hech narsa va’da qilma (qaytarish, chegirma, muddat, bepul). Parol, kalit so‘rama. Sen AI ekaningni yashirma.\n' +
          'FAQAT JSON qaytar: {"reply_now":"...","needs_operator":true|false,"operator_draft":"...","note":"operator uchun 1 gap, o‘zbekcha"}\n\n' +
          "QO'LLANMA:\n" + MERKO_GUIDE + (await learnedText()),
      },
      { role: 'user', content: `Biznes: ${tenantName}\n<yozishuv>\n${history}\n</yozishuv>\nJavob kutayotgan xabar(lar):\n${waiting.map((m) => m.body).join('\n').slice(0, 3000)}` },
    ],
    { maxTokens: 1000, temperature: 0.2 },
  );
  const j = parseJson(raw);
  if (!j || typeof j.reply_now !== 'string' || !j.reply_now.trim()) throw new Error('AI javobi tushunarsiz: ' + raw.slice(0, 120));
  // Biznes boshqa xabar yozib ulgurgan bo'lsa — eskisiga javob yozmaymiz (yangisi uchun alohida ishlaydi)
  const now = waitingOf(await tenantMessages(tenantId, 6));
  if (!now.length || now[now.length - 1].id !== last.id) return;
  const auto = await getSetting<boolean>('support_ai_auto', true);
  const lastHuman = [...msgs].reverse().find(isHuman);
  const operatorActive = !!lastHuman && Date.now() - new Date(lastHuman.created_at).getTime() < 20 * 60_000;
  const needsOperator = j.needs_operator === true || !!opts.escalated;
  if (auto && !operatorActive) {
    await sendAsMerko(tenantId, j.reply_now.trim(), AI_AUTHOR, null, { keepDraft: true, notify: false });
    await setSetting('support_ai_auto_count', { day: new Date().toISOString().slice(0, 10), n: (await autoToday()) + 1 });
  }
  if (!needsOperator && auto && !operatorActive) { await delSetting(`support_draft:${tenantId}`); return; }
  const draftText = String(j.operator_draft || j.reply_now).trim();
  const draft: SupportDraft = { for_msg_id: last.id, text: draftText.slice(0, 3000), note: String(j.note ?? '').slice(0, 300), created_at: new Date().toISOString() };
  await setSetting(`support_draft:${tenantId}`, draft);
  // AI Agent Markazi ulangan bo'lsa — loyiha u yerdan tugmalar bilan keladi (takror xabar yubormaymiz)
  if (await getSetting<string>('agent_api_token_hash', '')) return;
  const { notifySuperadmins } = await import('@/lib/telegram/notify-super');
  await notifySuperadmins(`🤖 <b>Operator kerak</b> · ${esc(tenantName)}\n💡 ${esc(draft.note)}\n\nJavob loyihasi:\n${esc(draft.text.slice(0, 1500))}\n\nYordam → Chatlar`);
}

export async function autoToday(): Promise<number> {
  const c = await getSetting<{ day: string; n: number }>('support_ai_auto_count', { day: '', n: 0 });
  return c.day === new Date().toISOString().slice(0, 10) ? c.n : 0;
}

export async function getDraft(tenantId: string): Promise<SupportDraft | null> {
  const d = await getSetting<SupportDraft | null>(`support_draft:${tenantId}`, null);
  if (!d || d.skipped) return null;
  const msgs = await tenantMessages(tenantId, 10);
  const answered = msgs.some((m) => isHuman(m) && m.created_at > d.created_at);
  return answered ? null : d; // operator javob yozgan bo'lsa — loyiha eskirgan
}
export async function skipDraft(tenantId: string) {
  const d = await getSetting<SupportDraft | null>(`support_draft:${tenantId}`, null);
  if (d) await setSetting(`support_draft:${tenantId}`, { ...d, skipped: true });
}

// ---------- AI Agent Markazi kaliti ----------
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export async function createAgentToken(): Promise<string> {
  const token = 'mrk_' + randomBytes(24).toString('base64url');
  await setSetting('agent_api_token_hash', sha(token));
  return token;
}
export async function checkAgentToken(token: string | null): Promise<boolean> {
  if (!token || token.length < 20) return false;
  const h = await getSetting<string>('agent_api_token_hash', '');
  if (!h) return false;
  const a = Buffer.from(sha(token)), b = Buffer.from(h);
  return a.length === b.length && timingSafeEqual(a, b);
}
