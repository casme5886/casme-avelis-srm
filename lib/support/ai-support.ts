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

export async function tenantMessages(tenantId: string, limit = 14, ownerId: string | null = null): Promise<Msg[]> {
  let tq = db().from('support_tickets').select('id').eq('tenant_id', tenantId);
  if (ownerId) tq = tq.eq('created_by', ownerId); // xodimning o'z suhbati
  const { data: ts } = await tq;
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
export async function sendAsMerko(tenantId: string, text: string, author = 'Merko', authorId: string | null = null, opts: { keepDraft?: boolean; notify?: boolean; ownerId?: string | null } = {}) {
  const body = String(text ?? '').trim().slice(0, 4000);
  if (!body) throw new Error("Xabar bo'sh");
  let tq = db().from('support_tickets').select('id').eq('tenant_id', tenantId).neq('status', 'resolved');
  if (opts.ownerId) tq = tq.eq('created_by', opts.ownerId);
  const { data: t } = await tq.order('updated_at', { ascending: false }).limit(1).maybeSingle();
  let ticketId = (t as any)?.id as string | undefined;
  if (!ticketId) {
    const { data: n, error } = await db().from('support_tickets').insert({ tenant_id: tenantId, created_by: opts.ownerId ?? authorId, author_name: author, subject: 'Merko jamoasi bilan suhbat', status: 'new', last_from: 'merko' } as any).select('id').single();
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

export type AiOpts = { escalated?: boolean; userId?: string | null; page?: string | null; draftOnly?: string; webSession?: boolean };

/** [[img:URL]] belgilari — chatdagi rasmlar (skrinshot). */
export const IMG_RE = /\[\[img:(https:\/\/[^\]\s]+)\]\]/g;
const imagesOf = (t: string) => [...t.matchAll(IMG_RE)].map((m) => m[1]);
const stripImgs = (t: string) => t.replace(IMG_RE, '[rasm]').trim();

/** Faqat shu sahifalarga amal tugmasi beriladi (AI boshqa joyga yo'naltirmaydi). */
const ACTION_PATHS = ['/employees/new', '/products/new', '/settings/subscription', '/settings/tills', '/settings/branches', '/settings/billz', '/import', '/warehouse/receive', '/warehouse/inventory', '/customers', '/reports', '/settings/telegram', '/profile/password', '/pos'];
function cleanActions(text: string): string {
  // AI ba'zan «ACTION:» ni tushirib qoldiradi: [[Matn|/yo'l]] → [[ACTION:Matn|/yo'l]]
  text = text.replace(/\[\[(?!ACTION:|img:|PROPOSAL:)([^|\]\[]{1,40})\|(\/[^\]\s]{0,300})\]\]/g, '[[ACTION:$1|$2]]');
  return text.replace(/\[\[ACTION:([^|\]]{1,40})\|([^\]\s]{1,300})\]\]/g, (all, label, url) => {
    const path = String(url).split('?')[0];
    return url.startsWith('/') && ACTION_PATHS.includes(path) ? `[[ACTION:${label}|${url}]]` : '';
  });
}

/**
 * Biznes chatga yozganda: AI DARHOL javob beradi (salom, "savolim bor", qanday qilinadi va h.k.).
 * AI biznesning o'z hisobini (tarif, muddat, xodimlar, smenalar, xatolar, rolga qarab sotuv) ko'radi — faqat o'qish.
 * Operator kerak bo'lgan masalada AI qisqa javob berib, operator uchun to'liq javob loyihasi tayyorlaydi.
 * Operator so'nggi 20 daqiqada yozishgan bo'lsa — AI aralashmaydi, faqat loyiha tayyorlaydi.
 */
export async function onTenantMessage(tenantId: string, opts: AiOpts = {}) {
  const msgs = await tenantMessages(tenantId, 14, opts.userId ?? null);
  const waiting = opts.draftOnly ? waitingForHuman(msgs) : waitingOf(msgs);
  if (!waiting.length) return;
  try {
    if (!aiConfigured()) throw new Error('AI_API_KEY sozlanmagan');
    await aiReply(tenantId, msgs, waiting, opts);
  } catch (e) {
    console.error('[support-ai]', e instanceof Error ? e.message : e);
    if (opts.draftOnly) return;
    // AI ishlamasa ham biznes javobsiz qolmasin: qabul qilindi xabari (30 daqiqada bir marta)
    const lastHuman = [...msgs].reverse().find(isHuman);
    const operatorActive = !!lastHuman && Date.now() - new Date(lastHuman.created_at).getTime() < 20 * 60_000;
    const recentFallback = msgs.some((m) => m.author_name === AI_AUTHOR && m.body.startsWith('Xabaringiz qabul qilindi') && Date.now() - new Date(m.created_at).getTime() < 30 * 60_000);
    if ((await getSetting<boolean>('support_ai_auto', true)) && !operatorActive && !recentFallback) {
      await sendAsMerko(tenantId, 'Xabaringiz qabul qilindi ✅ Operatorimiz tez orada javob beradi.', AI_AUTHOR, null, { keepDraft: true, notify: false, ownerId: opts.userId ?? null });
    }
  }
}

async function aiReply(tenantId: string, msgs: Msg[], waiting: Msg[], opts: AiOpts) {
  const last = waiting[waiting.length - 1];
  const { tenantContext } = await import('./tenant-context');
  const ctx = await tenantContext(tenantId, opts.userId ?? null).catch(() => '');
  const pendingText = await (await import('./ai-actions')).pendingProposalText(tenantId, opts.userId ?? null).catch(() => '');
  const history = msgs.slice(-12).map((m) => `${m.from_merko ? (m.author_name === AI_AUTHOR ? 'Merko AI' : 'Merko operator') : 'Biznes'}: ${stripImgs(m.body).slice(0, 1200)}`).join('\n');
  const waitingText = waiting.map((m) => stripImgs(m.body)).join('\n').slice(0, 3000);
  const imgs = waiting.flatMap((m) => imagesOf(m.body)).slice(-3);
  const system =
    "Sen Merko qo'llab-quvvatlash chatidagi AI yordamchisan (Intercom Fin darajasida). Biznes (Merko mijozi) chatga yozdi — unga DARHOL, samimiy, aniq javob ber.\n" +
    "Manbalar: QO'LLANMA, qo'shimcha bilimlar va BIZNES HISOBI (shu biznesning haqiqiy holati). To'qib chiqarma.\n" +
    '- Hisobga oid savol (obuna qachon tugaydi, nega kassir sotolmayapti, nechta xodim qo‘shsa bo‘ladi, kecha qancha sotdim, qanday xato chiqdi) — BIZNES HISOBI dan aniq javob ber. Sotuv raqami hisobda bo‘lmasa — bu foydalanuvchi roliga ko‘rinmaydi deb ayt.\n' +
    '- Xato/nosozlik haqida yozsa — avval BIZNES HISOBI dagi so‘nggi xatolarga qara; sababini oddiy tilda tushuntir. Skrinshot bo‘lsa — rasmda nima ko‘rinayotganini ayt.\n' +
    '- Salomlashsa yoki «savolim bor» desa — samimiy javob ber va savolini yozishini so‘ra.\n' +
    '- Merko’dan foydalanish — qo‘llanmadan to‘liq javob ber (qadamlar raqamlangan), bo‘limga havola: [Mahsulotlar](/products). needs_operator=false.\n' +
    `- Biznes biror ishni QILMOQCHI bo‘lsa (xodim qo‘shish, mahsulot qo‘shish, kassa ochish, parol almashtirish va h.k.) — javob oxirida tugma qo‘y: [[ACTION:Tugma matni|/yo'l?param=qiymat]]. Ruxsat etilgan yo'llar: ${ACTION_PATHS.join(', ')}. ` +
    "Xodim uchun: /employees/new?first=Ism&last=Familiya&role=kassir (rollar: admin, menejer, kassir, omborchi, operator). Mahsulot uchun: /products/new?name=Nomi&price=narx. Tugma faqat formani to‘ldirib ochadi — foydalanuvchi o‘zi tekshirib saqlaydi.\n" +
    '- Xato (sababini topa olmasang), to‘lov, tarif o‘zgartirish, ma’lumot yo‘qolishi, shikoyat, taklif yoki javob yo‘q bo‘lsa: needs_operator=true; reply_now da bilganingni ayt, kerak bo‘lsa aniqlashtiruvchi savol (qaysi bo‘lim, nima chiqdi, skrinshot yuboring) va «operatorimiz ham ko‘rib chiqadi» de. operator_draft — operator uchun to‘liq javob loyihasi.\n' +
    '- Do‘kon ishiga oid umumiy savollar (sotuvni oshirish, qaysi mahsulot yaxshi sotilyapti, narx belgilash, chegirma/aksiya, inventarizatsiya qanchada bir, kassir va xodimlarni nazorat, qoldiqni boshqarish, mijozlarni qaytarish) — tajribali chakana savdo maslahatchisidek amaliy javob ber (3-6 punkt) va iloji bo‘lsa BIZNES HISOBI dagi o‘z raqamlariga bog‘la (masalan: «X yaxshi sotilyapti — qoldig‘ini kuzating», «Y 30 kundan beri sotilmayapti — aksiya qiling»). Mos Merko bo‘limiga havola va kerak bo‘lsa amal tugmasi qo‘sh. needs_operator=false.\n' +
    '- Soliq, buxgalteriya hisobi, huquqiy masalalar (litsenziya, shartnoma, mehnat qonuni, fiskal talablar): faqat umumiy ma’lumot ber, aniq raqam/qaror aytma va oxirida «Aniq qaror uchun buxgalter yoki yuristga murojaat qiling» de. needs_operator=false.\n' +
    '- Merko va do‘kon ishiga aloqasi yo‘q mavzular (ob-havo, retsept, uy vazifasi, siyosat, umumiy suhbat): bitta muloyim jumla bilan «Men Merko va do‘koningiz ishi bo‘yicha yordam beraman» de va savol berishga taklif qil. needs_operator=false.\n' +
    '- Hech narsa va’da qilma (qaytarish, chegirma, muddat uzaytirish, bepul). Parol, kalit so‘rama. Boshqa biznes haqida gapirma. Sen AI ekaningni yashirma.\n' +
    '- KIRIM: foydalanuvchi kirim qilmoqchi bo‘lsa (matnda «X dan 50 ta keldi», «shu mahsulotga 20 ta kirim qil» yoki nakladnoy rasmi) — action={"kind":"receive","items":[{"name":"mahsulot nomi yoki shtrix-kod","qty":50,"cost":25000|null}]}. Rasmda nakladnoy bo‘lsa — undagi BARCHA qatorlarni o‘qi. reply_now: «Quyidagilarga kirim qilinadi, tekshirib tasdiqlang» (ro‘yxatni matnda takrorlama — karta chiqadi).\n' +
    '- NARX: narx o‘zgartirmoqchi bo‘lsa — action={"kind":"price","items":[{"name":"...","new_price":50000}]}. «Hamma kremlarni 10% oshir» kabi foizli so‘rovda BIZNES HISOBI dagi mahsulotlarni bilmasang — qaysi mahsulotlar ekanini so‘ra.\n' +
    '- Tasdiq kutayotgan ro‘yxat bo‘lsa va foydalanuvchi tuzatish yozsa («3-si 45 ta», «tonik emas krem», «kelish narxi 30 000») — action da TO‘LIQ yangilangan ro‘yxatni qaytar (o‘sha kind bilan). «ha», «tasdiqlayman», «to‘g‘ri» desa — action={"kind":"confirm"}. «bekor», «kerak emas» desa — action={"kind":"cancel"}.\n' +
    '- Hech qachon kirim/narxni o‘zing bajarilgan deb aytma — faqat ro‘yxat tayyorlaysan, foydalanuvchi tasdiqlaydi.\n' +
    'FAQAT JSON qaytar: {"reply_now":"...","needs_operator":true|false,"operator_draft":"...","note":"operator uchun 1 gap, o‘zbekcha","action":null|{...}}\n\n' +
    (ctx ? `BIZNES HISOBI (faqat o'qish, faqat shu biznes):\n${ctx}\n\n` : '') +
    (pendingText ? `${pendingText}\n\n` : '') +
    (opts.page ? `Foydalanuvchi chatni shu sahifadan ochdi: ${opts.page}\n\n` : '') +
    "QO'LLANMA:\n" + MERKO_GUIDE + (await learnedText());
  const userText = (opts.draftOnly ? `DIQQAT: ${opts.draftOnly}. Faqat operator uchun loyiha kerak.\n` : '') +
    `<yozishuv>\n${history}\n</yozishuv>\nJavob kutayotgan xabar(lar):\n${waitingText}${imgs.length ? `\n(${imgs.length} ta skrinshot ilova qilingan)` : ''}`;
  const ask = (withImages: boolean) => aiChat(
    [
      { role: 'system', content: system },
      withImages && imgs.length
        ? { role: 'user', content: [{ type: 'text' as const, text: userText }, ...imgs.map((url) => ({ type: 'image_url' as const, image_url: { url } }))] }
        : { role: 'user', content: userText },
    ],
    { maxTokens: 2200, temperature: 0.2 },
  );
  // Rasmni o'qiy olmasa — matn bilan qayta so'raymiz
  const raw = await ask(true).catch((e) => (imgs.length ? ask(false) : Promise.reject(e)));
  const j = parseJson(raw);
  if (!j || typeof j.reply_now !== 'string' || !j.reply_now.trim()) throw new Error('AI javobi tushunarsiz: ' + raw.slice(0, 120));
  const needsOperator = j.needs_operator === true || !!opts.escalated || !!opts.draftOnly;
  void logAiQuestion({ tenant_id: tenantId, user_id: opts.userId ?? null, role: 'chat', question: waitingText, answer: String(j.reply_now).slice(0, 2000), escalated: needsOperator });
  if (!opts.draftOnly) {
    // Biznes boshqa xabar yozib ulgurgan bo'lsa — eskisiga javob yozmaymiz (yangisi uchun alohida ishlaydi)
    const now = waitingOf(await tenantMessages(tenantId, 6, opts.userId ?? null));
    if (!now.length || now[now.length - 1].id !== last.id) return;
  }
  const auto = await getSetting<boolean>('support_ai_auto', true);
  const lastHuman = [...msgs].reverse().find(isHuman);
  const operatorActive = !!lastHuman && Date.now() - new Date(lastHuman.created_at).getTime() < 20 * 60_000;
  if (auto && !operatorActive && !opts.draftOnly) {
    let reply = cleanActions(j.reply_now.trim());
    // Amal (kirim / narx): AI ro'yxatni tayyorlaydi, foydalanuvchi tasdiqlaydi yoki tahrir yozadi
    if (j.action && opts.userId) {
      const { handleAiAction } = await import('./ai-actions');
      reply = await handleAiAction(tenantId, opts.userId, j.action, reply, { webSession: !!opts.webSession }).catch((e) => `${reply}\n\n⚠️ ${e instanceof Error ? e.message : 'Amalni tayyorlab bo‘lmadi'}`);
    }
    await sendAsMerko(tenantId, reply, AI_AUTHOR, null, { keepDraft: true, notify: false, ownerId: opts.userId ?? null });
    await setSetting('support_ai_auto_count', { day: new Date().toISOString().slice(0, 10), n: (await autoToday()) + 1 });
  }
  if (!needsOperator && auto && !operatorActive) { await delSetting(`support_draft:${tenantId}`); return; }
  const draftText = String(j.operator_draft || j.reply_now).trim();
  const draft: SupportDraft = { for_msg_id: last.id, text: draftText.slice(0, 3000), note: (opts.draftOnly ? `👎 ${opts.draftOnly}. ` : '') + String(j.note ?? '').slice(0, 300), created_at: new Date().toISOString() };
  await setSetting(`support_draft:${tenantId}`, draft);
  const { data: tn } = await db().from('tenants').select('name').eq('id', tenantId).maybeSingle();
  // AI Agent Markazi ulangan bo'lsa — loyiha u yerdan tugmalar bilan keladi (takror xabar yubormaymiz)
  if (await getSetting<string>('agent_api_token_hash', '')) return;
  const { notifySuperadmins } = await import('@/lib/telegram/notify-super');
  await notifySuperadmins(`🤖 <b>Operator kerak</b> · ${esc((tn as any)?.name ?? '')}\n💡 ${esc(draft.note)}\n\nJavob loyihasi:\n${esc(draft.text.slice(0, 1500))}\n\nYordam → Chatlar`);
}

/** 👍/👎: AI javobiga biznes bahosi. 👎 bo'lsa — operator uchun loyiha tayyorlanadi. */
export async function rateAiMessage(tenantId: string, messageId: string, value: 1 | -1, userId: string | null) {
  const { data: m } = await db().from('support_messages').select('id, ticket_id, author_name, from_merko, body').eq('id', messageId).maybeSingle();
  if (!m || (m as any).author_name !== AI_AUTHOR) throw new Error('Xabar topilmadi');
  const { data: t } = await db().from('support_tickets').select('tenant_id').eq('id', (m as any).ticket_id).maybeSingle();
  if ((t as any)?.tenant_id !== tenantId) throw new Error('Xabar topilmadi');
  await db().from('support_messages').update({ ai_rating: value } as any).eq('id', messageId);
  if (value === -1) await onTenantMessage(tenantId, { draftOnly: 'Biznes AI javobini yoqtirmadi', userId });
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
