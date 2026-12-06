'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { formatZodError } from '@/lib/utils/zod-error';

// ✅ 030-migratsiyadan keyin `payment_type` biror ENUM'ga bog'liq EMAS —
// admin istalgan nomdagi to'lov turini qo'sha oladi. `code` — faqat
// texnik identifikator (kichik harf/raqam/pastki chiziq), `displayName`
// — foydalanuvchiga ko'rinadigan nom.
const codeSlugRegex = /^[a-z0-9_]+$/;
export type PaymentCode = string;

// =====================================================================
// O'QISH — barcha autentifikatsiya qilingan foydalanuvchi uchun ochiq
// (RLS: payment_methods_select_all).
// =====================================================================

/** Admin sozlamalar paneli uchun — yoqilgan/o'chirilgan barchasi. */
export async function listPaymentMethodsAction() {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('payment_methods')
    .select('*')
    .order('sort_order');

  if (error) throw new Error(error.message);
  return data;
}

/** POS uchun — faqat yoqilganlari, tartib bo'yicha. */
export async function listEnabledPaymentMethodsAction() {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('payment_methods')
    .select('*')
    .eq('is_enabled', true)
    .order('sort_order');

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// YOZISH — faqat admin (RLS: payment_methods_admin_*).
// =====================================================================

const createSchema = z.object({
  code: z
    .string()
    .min(2, 'kod kamida 2 belgi')
    .regex(codeSlugRegex, 'faqat kichik lotin harflari, raqam va pastki chiziq (_)'),
  displayName: z.string().min(1, 'nom kiritilishi shart'),
});

export async function createPaymentMethodAction(input: z.input<typeof createSchema>) {
  await requireRole(['admin']);
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data: maxSort } = await supabase
    .from('payment_methods')
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from('payment_methods')
    .insert({
      code: parsed.data.code,
      display_name: parsed.data.displayName,
      sort_order: (maxSort?.sort_order ?? 0) + 1,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath('/settings');
  revalidatePath('/pos');
  return data;
}

const updateSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1).optional(),
  isEnabled: z.boolean().optional(),
});

export async function updatePaymentMethodAction(input: z.input<typeof updateSchema>) {
  await requireRole(['admin']);
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();
  const patch: Record<string, unknown> = {};
  if (d.displayName !== undefined) patch.display_name = d.displayName;
  if (d.isEnabled !== undefined) patch.is_enabled = d.isEnabled;

  const { error } = await supabase.from('payment_methods').update(patch).eq('id', d.id);
  if (error) throw new Error(error.message);

  revalidatePath('/settings');
  revalidatePath('/pos');
}

export async function deletePaymentMethodAction(id: string) {
  await requireRole(['admin']);
  const supabase = await createClient();

  const { error } = await supabase.from('payment_methods').delete().eq('id', id);
  if (error) throw new Error(error.message);

  revalidatePath('/settings');
  revalidatePath('/pos');
}

/** Tartibni saqlash: ids — kassada ko'rinadigan ketma-ketlik */
export async function reorderPaymentMethodsAction(ids: string[]) {
  await requireRole(['admin']);
  const parsed = z.array(z.string().uuid()).max(50).safeParse(ids);
  if (!parsed.success) throw formatZodError(parsed.error);
  const supabase = await createClient();
  for (let i = 0; i < parsed.data.length; i++) {
    const { error } = await supabase.from('payment_methods').update({ sort_order: i + 1 }).eq('id', parsed.data[i]);
    if (error) throw new Error(error.message);
  }
  revalidatePath('/settings');
  revalidatePath('/pos');
}
