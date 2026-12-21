import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

// =====================================================================
// 🤖 AI amallari (kirim, narx) — HAR DOIM tasdiq bilan.
// AI matn yoki nakladnoy rasmidan ro'yxat tuzadi → mahsulotlar katalogdan topiladi →
// chatda «shu mahsulotlarga shuncha kirim qilinadi, tasdiqlaysizmi?» kartasi chiqadi.
// Foydalanuvchi «3-si 45 ta» kabi tuzatish yozsa — AI ro'yxatni darhol yangilaydi (yangi karta).
// Faqat «✅ Tasdiqlash» (yoki chatda «tasdiqlayman») dan keyin bajariladi, foydalanuvchining o'z huquqi bilan.
// =====================================================================

export type ProposalKind = 'receive' | 'price';
export type ProposalItem = {
  query: string; // foydalanuvchi yozgani
  product_id: string | null;
  name: string | null; // katalogdagi nomi
  qty?: number | null;
  cost?: number | null;
  old_price?: number | null;
  new_price?: number | null;
  candidates?: string[]; // topilmasa — o'xshashlari
};
export type Proposal = { id: string; tenant_id: string; user_id: string; kind: ProposalKind; items: ProposalItem[]; status: string; result: string | null; created_at: string };

const ROLES: Record<ProposalKind, string[]> = { receive: ['admin', 'omborchi'], price: ['admin', 'menejer'] };
const KIND_UZ: Record<ProposalKind, string> = { receive: 'kirim', price: 'narx o‘zgartirish' };
const db = () => createAdminClient();
const num = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export async function pendingProposal(tenantId: string, userId: string): Promise<Proposal | null> {
  const { data } = await db().from('support_ai_proposals').select('*').eq('tenant_id', tenantId).eq('user_id', userId).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  // 2 soatdan eski qoralama — eskirgan
  if (Date.now() - new Date((data as any).created_at).getTime() > 2 * 3600_000) return null;
  return data as Proposal;
}

/** AI promptiga: kutilayotgan ro'yxat (tuzatish yozilsa — AI uni yangilaydi). */
export async function pendingProposalText(tenantId: string, userId: string | null): Promise<string> {
  if (!userId) return '';
  const p = await pendingProposal(tenantId, userId);
  if (!p) return '';
  return `TASDIQ KUTAYOTGAN ${KIND_UZ[p.kind].toUpperCase()} RO'YXATI (foydalanuvchi tuzatish yozsa — action da TO'LIQ yangilangan ro'yxatni qaytar; «ha/tasdiqlayman» desa — action.kind="confirm"; «bekor» desa — action.kind="cancel"):\n` +
    p.items.map((it, i) => `${i + 1}. ${it.name ?? it.query}${it.product_id ? '' : ' (KATALOGDA TOPILMADI)'}` + (p.kind === 'receive' ? ` — ${it.qty ?? '?'} dona${it.cost != null ? `, kelish narxi ${it.cost}` : ''}` : ` — ${it.old_price ?? '?'} → ${it.new_price ?? '?'} so'm`)).join('\n');
}

/** Foydalanuvchi yozgan nomni katalogdan topadi (variantlar ham). */
async function matchItem(tenantId: string, query: string): Promise<{ id: string | null; name: string | null; price: number | null; candidates: string[] }> {
  const q = query.trim();
  const words = q.toLowerCase().replace(/[^\p{L}\p{N}%\s-]/gu, ' ').split(/\s+/).filter((w) => w.length >= 2).slice(0, 6);
  if (!words.length) return { id: null, name: null, price: null, candidates: [] };
  // shtrix-kod yoki SKU
  if (/^[\w-]{5,}$/.test(q)) {
    const { data } = await db().from('products').select('id, name_i18n, sale_price').eq('tenant_id', tenantId).is('deleted_at', null).or(`barcode.eq.${q},sku.ilike.${q}`).limit(1);
    if (data?.[0]) return { id: (data[0] as any).id, name: (data[0] as any).name_i18n?.uz ?? q, price: num((data[0] as any).sale_price), candidates: [] };
  }
  const longest = [...words].sort((a, b) => b.length - a.length)[0];
  const { data } = await db().from('products').select('id, name_i18n, sale_price, parent_id').eq('tenant_id', tenantId).is('deleted_at', null).ilike('name_i18n->>uz', `%${longest}%`).limit(80);
  const rows = ((data ?? []) as any[]).map((r) => ({ ...r, nm: String(r.name_i18n?.uz ?? '') }));
  const score = (nm: string) => { const t = nm.toLowerCase(); return words.filter((w) => t.includes(w)).length / words.length; };
  const ranked = rows.map((r) => ({ r, s: score(r.nm) })).sort((a, b) => b.s - a.s || a.r.nm.length - b.r.nm.length);
  // Variantli mahsulot (ota) emas, aniq variant kerak: otaning bolalari bor bo'lsa — eng mos bolani olamiz
  const parents = new Set(rows.filter((r) => r.parent_id).map((r) => r.parent_id));
  const best = ranked.find((x) => !parents.has(x.r.id));
  if (best && best.s >= 0.6) return { id: best.r.id, name: best.r.nm, price: num(best.r.sale_price), candidates: [] };
  return { id: null, name: null, price: null, candidates: ranked.slice(0, 3).map((x) => x.r.nm).filter(Boolean) };
}

async function roleOf(userId: string): Promise<string> {
  const { data } = await db().from('profiles').select('role').eq('id', userId).maybeSingle();
  return String((data as any)?.role ?? '');
}

/**
 * AI javobidagi `action` ni bajaradi: yangi/yangilangan ro'yxat → tasdiq kartasi; confirm → bajarish; cancel → bekor.
 * Qaytaradi: chatga yoziladigan AI matni (karta belgisi bilan).
 */
export async function handleAiAction(tenantId: string, userId: string, action: any, reply: string, opts: { webSession: boolean }): Promise<string> {
  const kind = String(action?.kind ?? '');
  const pending = await pendingProposal(tenantId, userId);
  if (kind === 'cancel') {
    if (pending) await db().from('support_ai_proposals').update({ status: 'cancelled', decided_at: new Date().toISOString() } as any).eq('id', pending.id);
    return reply || 'Bekor qilindi.';
  }
  if (kind === 'confirm') {
    if (!pending) return reply || 'Tasdiqlanadigan ro‘yxat topilmadi.';
    if (!opts.webSession) return `${reply}\n\nTasdiqlash uchun ilovadagi kartada «✅ Tasdiqlash» tugmasini bosing.`;
    const r = await executeProposal(pending.id, userId);
    return r;
  }
  if (kind !== 'receive' && kind !== 'price') return reply;
  const role = await roleOf(userId);
  if (!ROLES[kind].includes(role)) return `${reply}\n\n🔒 ${KIND_UZ[kind] === 'kirim' ? 'Kirim' : 'Narx o‘zgartirish'} faqat ${ROLES[kind].join(' va ')} uchun. Sizning rolingiz: ${role || '—'}.`;
  const raw: any[] = Array.isArray(action.items) ? action.items.slice(0, 60) : [];
  if (!raw.length) return reply;
  const items: ProposalItem[] = [];
  for (const it of raw) {
    const query = String(it?.name ?? '').slice(0, 120);
    if (!query) continue;
    const m = await matchItem(tenantId, query);
    if (kind === 'receive') {
      const qty = num(it.qty);
      items.push({ query, product_id: m.id, name: m.name, qty: qty && qty > 0 ? qty : null, cost: num(it.cost), candidates: m.candidates });
    } else {
      items.push({ query, product_id: m.id, name: m.name, old_price: m.price, new_price: num(it.new_price), candidates: m.candidates });
    }
  }
  if (!items.length) return reply;
  if (pending) await db().from('support_ai_proposals').update({ status: 'replaced', decided_at: new Date().toISOString() } as any).eq('id', pending.id);
  const { data: p, error } = await db().from('support_ai_proposals').insert({ tenant_id: tenantId, user_id: userId, kind, items } as any).select('id').single();
  if (error || !p) throw new Error(error?.message ?? 'Ro‘yxat saqlanmadi');
  const missing = items.filter((i) => !i.product_id).length;
  return `${reply}\n[[PROPOSAL:${(p as any).id}]]` + (missing ? `\n⚠️ ${missing} ta mahsulot katalogda topilmadi — nomini aniqroq yozing yoki tuzatish yuboring.` : '');
}

/** Tasdiqdan keyin bajarish — foydalanuvchining o'z sessiyasi va huquqi bilan (server action ichida). */
export async function executeProposal(id: string, userId: string): Promise<string> {
  const { data } = await db().from('support_ai_proposals').select('*').eq('id', id).maybeSingle();
  const p = data as Proposal | null;
  if (!p || p.user_id !== userId) throw new Error('Ro‘yxat topilmadi');
  if (p.status !== 'pending') return p.status === 'done' ? 'Bu ro‘yxat allaqachon bajarilgan.' : 'Bu ro‘yxat endi amal qilmaydi (yangilangan yoki bekor qilingan).';
  const ok: string[] = [];
  const bad: string[] = [];
  if (p.kind === 'receive') {
    const { quickReceiveAction } = await import('@/lib/actions/warehouse');
    for (const it of p.items) {
      if (!it.product_id || !it.qty) { bad.push(`${it.name ?? it.query} — ${it.product_id ? 'soni yo‘q' : 'topilmadi'}`); continue; }
      try {
        await quickReceiveAction({ productId: it.product_id, quantity: it.qty, costPrice: it.cost ?? null });
        ok.push(`${it.name} — ${it.qty} dona`);
      } catch (e) {
        bad.push(`${it.name} — ${e instanceof Error ? e.message : 'xato'}`);
      }
    }
  } else {
    const { adminSetPriceAction, requestPriceChangeAction } = await import('@/lib/actions/products');
    for (const it of p.items) {
      if (!it.product_id || !it.new_price || it.new_price <= 0) { bad.push(`${it.name ?? it.query} — ${it.product_id ? 'yangi narx yo‘q' : 'topilmadi'}`); continue; }
      try {
        try {
          await adminSetPriceAction({ productId: it.product_id, newPrice: it.new_price, reason: 'AI yordamchi orqali' });
          ok.push(`${it.name}: ${it.old_price ?? '?'} → ${it.new_price} so'm`);
        } catch {
          // Egasi bo'lmagan menejer — narx o'zgarishi so'rovi (egasi tasdiqlaydi)
          await requestPriceChangeAction({ productId: it.product_id, newPrice: it.new_price, reason: 'AI yordamchi orqali' });
          ok.push(`${it.name}: ${it.new_price} so'm — tasdiqlash uchun egasiga yuborildi`);
        }
      } catch (e) {
        bad.push(`${it.name} — ${e instanceof Error ? e.message : 'xato'}`);
      }
    }
  }
  const result = [ok.length ? `✅ Bajarildi (${ok.length}):\n${ok.map((x) => '• ' + x).join('\n')}` : '', bad.length ? `⚠️ Bajarilmadi (${bad.length}):\n${bad.map((x) => '• ' + x).join('\n')}` : ''].filter(Boolean).join('\n\n');
  await db().from('support_ai_proposals').update({ status: ok.length ? 'done' : 'failed', result, decided_at: new Date().toISOString() } as any).eq('id', id);
  return result || 'Hech narsa bajarilmadi.';
}

export async function getProposal(id: string, tenantId: string): Promise<Proposal | null> {
  const { data } = await db().from('support_ai_proposals').select('*').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  return (data as Proposal) ?? null;
}
export async function cancelProposal(id: string, userId: string) {
  await db().from('support_ai_proposals').update({ status: 'cancelled', decided_at: new Date().toISOString() } as any).eq('id', id).eq('user_id', userId).eq('status', 'pending');
}
/** Kartadagi bitta qatorni qo'lda tuzatish (soni / narx). */
export async function patchProposalItem(id: string, userId: string, index: number, patch: { qty?: number | null; cost?: number | null; new_price?: number | null }) {
  const { data } = await db().from('support_ai_proposals').select('*').eq('id', id).eq('user_id', userId).eq('status', 'pending').maybeSingle();
  const p = data as Proposal | null;
  if (!p || !p.items[index]) throw new Error('Ro‘yxat topilmadi');
  const it = { ...p.items[index] };
  if (patch.qty !== undefined) it.qty = num(patch.qty);
  if (patch.cost !== undefined) it.cost = num(patch.cost);
  if (patch.new_price !== undefined) it.new_price = num(patch.new_price);
  const items = [...p.items];
  items[index] = it;
  await db().from('support_ai_proposals').update({ items } as any).eq('id', id);
  return { ...p, items };
}
