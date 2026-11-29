'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/lib/supabase/admin';

export type LoyaltyCard = {
  id: string;
  name: string;
  min_amount: number;
  required_count: number;
  reward_bonus: number;
  reward_note: string | null;
  is_active: boolean;
  customers: number;
  rewards: number;
};

/** Bonus foizi va sodiqlik kartalari (do'kon admini uchun). */
export async function getLoyaltySettingsAction() {
  const user = await requireRole(['admin', 'menejer']);
  const db = createAdminClient(user.tenantId ?? undefined);
  const [{ data: tn }, { data: set }, { data: cards }, { data: prog }, { data: rew }] = await Promise.all([
    db.from('tenants').select('modules').eq('id', user.tenantId).maybeSingle(),
    db.from('company_settings').select('bonus_enabled, bonus_percent').eq('tenant_id', user.tenantId).maybeSingle(),
    db.from('loyalty_cards').select('*').eq('tenant_id', user.tenantId).order('created_at'),
    db.from('loyalty_card_progress').select('card_id').eq('tenant_id', user.tenantId).gt('stamps', 0),
    db.from('loyalty_rewards').select('card_id').eq('tenant_id', user.tenantId),
  ]);
  const count = (rows: any[] | null, id: string) => (rows ?? []).filter((r) => r.card_id === id).length;
  return {
    canEdit: user.role === 'admin',
    cardsEnabled: ((tn as any)?.modules ?? {}).loyalty_cards !== false,
    bonusEnabled: (set as any)?.bonus_enabled ?? true,
    bonusPercent: Number((set as any)?.bonus_percent ?? 1),
    cards: ((cards ?? []) as any[]).map(
      (c): LoyaltyCard => ({
        ...c,
        min_amount: Number(c.min_amount),
        reward_bonus: Number(c.reward_bonus),
        customers: count(prog as any[], c.id),
        rewards: count(rew as any[], c.id),
      })
    ),
  };
}

export async function saveBonusSettingsAction(input: { enabled: boolean; percent: number }) {
  const user = await requireRole(['admin']);
  const p = Number(input.percent);
  if (!(p >= 0 && p <= 50)) return { error: "Foiz 0 dan 50 gacha bo'lishi kerak" };
  const { error } = await createAdminClient(user.tenantId ?? undefined)
    .from('company_settings')
    .update({ bonus_enabled: input.enabled, bonus_percent: Math.round(p * 100) / 100 })
    .eq('tenant_id', user.tenantId);
  if (error) return { error: error.message };
  revalidatePath('/settings/loyalty');
  return { ok: true };
}

const cardSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, 'Nomini yozing').max(60),
  minAmount: z.number().min(0),
  requiredCount: z.number().int().min(2, 'Kamida 2 ta xarid').max(100),
  rewardBonus: z.number().min(0),
  rewardNote: z.string().trim().max(120).optional(),
  isActive: z.boolean(),
});

export async function saveLoyaltyCardAction(input: z.input<typeof cardSchema>) {
  const user = await requireRole(['admin']);
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  if (d.rewardBonus <= 0 && !d.rewardNote) return { error: "Sovg'a bonus summasini yoki sovg'a nomini yozing" };
  const row = {
    name: d.name,
    min_amount: d.minAmount,
    required_count: d.requiredCount,
    reward_bonus: d.rewardBonus,
    reward_note: d.rewardNote || null,
    is_active: d.isActive,
  };
  const db = createAdminClient(user.tenantId ?? undefined);
  const { error } = d.id
    ? await db.from('loyalty_cards').update(row).eq('id', d.id).eq('tenant_id', user.tenantId)
    : await db.from('loyalty_cards').insert({ ...row, tenant_id: user.tenantId });
  if (error) return { error: error.message };
  revalidatePath('/settings/loyalty');
  return { ok: true };
}

export async function deleteLoyaltyCardAction(id: string) {
  const user = await requireRole(['admin']);
  const { error } = await createAdminClient(user.tenantId ?? undefined).from('loyalty_cards').delete().eq('id', id).eq('tenant_id', user.tenantId);
  if (error) return { error: error.message };
  revalidatePath('/settings/loyalty');
  return { ok: true };
}
