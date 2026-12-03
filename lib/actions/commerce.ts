'use server';

import { tokenOrFilters } from '@/lib/search';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { sanitizeSearchTerm } from '@/lib/utils';

// =====================================================================
// ZOD SXEMALARI — PROMOTIONS
// `mechanism` bo'yicha discriminated union — DB'dagi
// `chk_mechanism_fields` CHECK constraint bilan 1:1 mos (ikki qatlamli
// validatsiya: Zod ilova darajasida, CHECK DB darajasida).
// =====================================================================

const targetSchema = z
  .object({
    productId: z.string().uuid().optional(),
    categoryId: z.string().uuid().optional(),
    brandId: z.string().uuid().optional(),
  })
  .refine((t) => [t.productId, t.categoryId, t.brandId].filter(Boolean).length === 1, {
    message: 'aynan bitta maydon (productId/categoryId/brandId) to\'ldirilishi shart',
  });

const promotionBaseSchema = z.object({
  code: z
    .string()
    .min(3, 'promo kod kamida 3 belgi')
    .transform((s) => s.toUpperCase()),
  name: z.string().min(1, 'nom kiritilishi shart'),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  usageLimitTotal: z.number().int().positive().optional(),
  usageLimitPerCustomer: z.number().int().positive().optional(),
  targets: z.array(targetSchema).optional(),
});

const createPromotionSchema = z.discriminatedUnion('mechanism', [
  promotionBaseSchema.extend({
    mechanism: z.literal('percent_discount'),
    discountPercent: z.number().min(0.01).max(100),
  }),
  promotionBaseSchema.extend({
    mechanism: z.literal('fixed_discount'),
    discountAmount: z.number().positive(),
  }),
  promotionBaseSchema.extend({
    mechanism: z.literal('buy_x_get_y'),
    buyQuantity: z.number().positive(),
    getQuantity: z.number().positive(),
  }),
  promotionBaseSchema.extend({
    mechanism: z.literal('free_gift'),
    giftProductId: z.string().uuid(),
  }),
]);

const listPromotionsSchema = z.object({
  searchTerm: z.string().optional(),
  isActive: z.boolean().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
});

/** RISK: 🟢 Past — FAQAT O'QISH. RLS "promotions_select": barcha authenticated. */
export async function listPromotionsAction(input: z.input<typeof listPromotionsSchema> = {}) {
  await requireAuth();

  const parsed = listPromotionsSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('promotions')
    .select('*, promotion_targets(count)', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (d.searchTerm) {
    for (const f of tokenOrFilters(sanitizeSearchTerm(d.searchTerm), ['code', 'name'])) query = query.or(f);
  }
  if (d.isActive !== undefined) query = query.eq('is_active', d.isActive);

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

export async function getPromotionByIdAction(promotionId: string) {
  await requireAuth();

  const parsed = z.string().uuid().safeParse(promotionId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('promotions')
    .select('*, promotion_targets(*), promotion_usages(count)')
    .eq('id', promotionId)
    .single();

  if (error) throw new Error('Promo topilmadi');
  return data;
}

/**
 * RISK: 🟢 Past — RPC yo'q, oddiy RLS-himoyalangan jadval yozuvi
 * (`promotions_write`: admin, menejer). `code` unique constraint DB
 * darajasida — dublikat kod urinishi tushunarli xatoga aylantiriladi.
 */
export async function createPromotionAction(input: z.input<typeof createPromotionSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = createPromotionSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const insertPayload: Record<string, unknown> = {
    code: d.code,
    name: d.name,
    mechanism: d.mechanism,
    starts_at: d.startsAt ?? null,
    ends_at: d.endsAt ?? null,
    usage_limit_total: d.usageLimitTotal ?? null,
    usage_limit_per_customer: d.usageLimitPerCustomer ?? null,
  };

  if (d.mechanism === 'percent_discount') insertPayload.discount_percent = d.discountPercent;
  if (d.mechanism === 'fixed_discount') insertPayload.discount_amount = d.discountAmount;
  if (d.mechanism === 'buy_x_get_y') {
    insertPayload.buy_quantity = d.buyQuantity;
    insertPayload.get_quantity = d.getQuantity;
  }
  if (d.mechanism === 'free_gift') insertPayload.gift_product_id = d.giftProductId;

  const { data: promo, error } = await supabase
    .from('promotions')
    .insert(insertPayload)
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(`"${d.code}" kodli promo allaqachon mavjud`);
    }
    throw new Error(error.message);
  }

  if (d.targets && d.targets.length > 0) {
    const { error: targetsError } = await supabase.from('promotion_targets').insert(
      d.targets.map((t) => ({
        promotion_id: promo.id,
        product_id: t.productId ?? null,
        category_id: t.categoryId ?? null,
        brand_id: t.brandId ?? null,
      }))
    );
    if (targetsError) {
      // Compensating action — promo qamrovsiz (targetsiz) qolib
      // ketmasligi uchun, agar targetlar noto'g'ri bo'lsa, promo ham
      // o'chiriladi.
      await supabase.from('promotions').delete().eq('id', promo.id);
      throw new Error(`Promo qamrovini belgilashda xato: ${targetsError.message}`);
    }
  }

  await supabase.from('audit_logs').insert({
    table_name: 'promotions',
    record_id: promo.id,
    action: 'insert',
    new_data: { code: d.code, mechanism: d.mechanism },
    user_id: user.id,
  });

  revalidatePath('/promotions');
  return promo;
}

const updatePromotionSchema = z.object({
  promotionId: z.string().uuid(),
  isActive: z.boolean().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  usageLimitTotal: z.number().int().positive().nullable().optional(),
});

/**
 * RISK: 🟢 Past. Faqat "operatsion" maydonlar (faollik, tugash sanasi,
 * limit) o'zgartiriladi — `mechanism`/`discount_*` kabi asosiy hisob
 * maydonlari BU YERDA YO'Q (agar chegirma turi/qiymati o'zgarishi
 * kerak bo'lsa, yangi promo yaratish tavsiya etiladi — mavjud promo
 * allaqachon ishlatilgan bo'lishi mumkin, uni "orqaga qarab" o'zgartirish
 * `promotion_usages`dagi tarixiy `discount_applied` bilan mos kelmay
 * qolishi mumkin).
 */
export async function updatePromotionAction(input: z.input<typeof updatePromotionSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = updatePromotionSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { promotionId, ...rest } = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (rest.isActive !== undefined) updatePayload.is_active = rest.isActive;
  if (rest.endsAt !== undefined) updatePayload.ends_at = rest.endsAt;
  if (rest.usageLimitTotal !== undefined) updatePayload.usage_limit_total = rest.usageLimitTotal;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('promotions')
    .update(updatePayload)
    .eq('id', promotionId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'promotions',
    record_id: promotionId,
    action: 'update',
    new_data: { changed_fields: Object.keys(updatePayload) },
    user_id: user.id,
  });

  revalidatePath('/promotions');
  return data;
}

const applyPromoPreviewSchema = z.object({
  code: z.string().min(1),
  channel: z.enum(['offline', 'api']),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().positive(),
        unitPrice: z.number().positive(),
      })
    )
    .min(1),
});

/**
 * ⚠️ MUHIM ARXITEKTURA ESLATMASI: bu — HAQIQIY "dry run" EMAS.
 * DB'dagi `apply_promotion()` RPC har doim MAVJUD order_id talab qiladi
 * va promotion_usages'ga DARHOL yozadi (order hali yaratilmagan bo'lsa,
 * uni chaqirib bo'lmaydi). Shuning uchun checkout'dan OLDIN "taxminiy"
 * ko'rsatish uchun BU YERDA hisob-kitob logikasi QAYTA YOZILGAN (JS'da).
 *
 * NATIJA: bu funksiya faqat `percent_discount` va `fixed_discount` uchun
 * ANIQ (deterministik, stockga bog'liq emas); `buy_x_get_y` va
 * `free_gift` uchun esa faqat TAXMINIY ko'rsatadi va yakuniy hisob
 * checkout vaqtida (`create_order_core` -> `apply_promotion`) haqiqiy
 * bo'lishini alohida belgilaydi.
 *
 * ⚠️ TEXNIK QARZ: agar kelajakda DB'dagi `apply_promotion()` mantig'i
 * o'zgarsa (masalan yangi mexanizm qo'shilsa), BU FUNKSIYA HAM QO'LDA
 * YANGILANISHI SHART — ikkalasi orasida avtomatik sinxronlash yo'q.
 * Bu SQL patch ro'yxatida alohida qayd etiladi.
 */
export async function applyPromoPreviewAction(input: z.input<typeof applyPromoPreviewSchema>) {
  await requireAuth();

  const parsed = applyPromoPreviewSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data: promo, error } = await supabase
    .from('promotions')
    .select('*, promotion_targets(*)')
    .eq('code', d.code.toUpperCase())
    .eq('is_active', true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!promo) return { valid: false, reason: 'Promo kod topilmadi yoki faol emas', discount: 0 };

  const now = new Date();
  if (promo.starts_at && now < new Date(promo.starts_at)) {
    return { valid: false, reason: 'Promo hali boshlanmagan', discount: 0 };
  }
  if (promo.ends_at && now > new Date(promo.ends_at)) {
    return { valid: false, reason: 'Promo muddati tugagan', discount: 0 };
  }

  if (promo.usage_limit_total) {
    const { count } = await supabase
      .from('promotion_usages')
      .select('*', { count: 'exact', head: true })
      .eq('promotion_id', promo.id);
    if ((count ?? 0) >= promo.usage_limit_total) {
      return { valid: false, reason: 'Promo ishlatish limiti tugagan', discount: 0 };
    }
  }

  const subtotal = d.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);

  let estimatedDiscount = 0;
  let isExact = true;

  switch (promo.mechanism) {
    case 'percent_discount':
      estimatedDiscount = subtotal * (promo.discount_percent / 100);
      break;
    case 'fixed_discount':
      estimatedDiscount = promo.discount_amount;
      break;
    case 'buy_x_get_y':
    case 'free_gift':
      // Taxminiy — aniq hisob checkout vaqtida server tomonida bo'ladi
      isExact = false;
      estimatedDiscount = 0;
      break;
  }

  return {
    valid: true,
    reason: null,
    mechanism: promo.mechanism,
    estimatedDiscount,
    isExact,
    note: isExact
      ? null
      : 'Bu turdagi promo uchun aniq chegirma faqat sotuvni yakunlaganda hisoblanadi',
  };
}

// =====================================================================
// GIFT CARD
// =====================================================================

const listGiftCardsSchema = z.object({
  searchTerm: z.string().optional(),
  status: z.enum(['active', 'used', 'expired']).optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
  sortBy: z.enum(['date', 'balance']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

/** RISK: 🟢 Past — FAQAT O'QISH. RLS "gift_cards_select": admin, menejer, kassir. */
export async function listGiftCardsAction(input: z.input<typeof listGiftCardsSchema> = {}) {
  await requireRole(['admin', 'menejer', 'kassir']);

  const parsed = listGiftCardsSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('gift_cards')
    .select('*, customers(full_name)', { count: 'exact' })
    .order(d.sortBy === 'balance' ? 'remaining_balance' : 'created_at', { ascending: d.sortDir === 'asc' });

  if (d.searchTerm) for (const f of tokenOrFilters(d.searchTerm, ['code'])) query = query.or(f);
  if (d.status) query = query.eq('status', d.status);

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

const issueGiftCardSchema = z.object({
  code: z.string().min(4, 'kod kamida 4 belgi'),
  initialBalance: z.number().positive('boshlang\'ich balans musbat bo\'lishi kerak'),
  currencyCode: z.string().length(3).default('UZS'),
  expiresAt: z.string().datetime().optional(),
  issuedToCustomerId: z.string().uuid().optional(),
});

/**
 * RISK: 🟡 O'rta — moliyaviy instrument yaratadi (gift card = keyinchalik
 * pul o'rnini bosadigan qiymat). Faqat admin/menejer.
 */
export async function issueGiftCardAction(input: z.input<typeof issueGiftCardSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = issueGiftCardSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('gift_cards')
    .insert({
      code: d.code,
      initial_balance: d.initialBalance,
      remaining_balance: d.initialBalance,
      currency_code: d.currencyCode,
      expires_at: d.expiresAt ?? null,
      issued_to_customer_id: d.issuedToCustomerId ?? null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(`"${d.code}" kodli gift card allaqachon mavjud`);
    }
    throw new Error(error.message);
  }

  await supabase.from('gift_card_transactions').insert({
    gift_card_id: data.id,
    amount: d.initialBalance,
    type: 'issue',
  });

  await supabase.from('audit_logs').insert({
    table_name: 'gift_cards',
    record_id: data.id,
    action: 'issue',
    new_data: { code: d.code, initial_balance: d.initialBalance },
    user_id: user.id,
  });

  revalidatePath('/gift-cards');
  return data;
}

/**
 * RISK: 🟢 Past — FAQAT O'QISH, hech narsani o'zgartirmaydi.
 *
 * ⚠️ RACE CONDITION HAQIDA MUHIM ESLATMA: bu funksiya `FOR UPDATE`
 * ISHLATMAYDI (chunki oddiy "balansni ko'rish", tranzaksiya emas).
 * Bu yerda ko'rsatilgan balans EKRANGA CHIQARILGAN PAYTDAGI holat —
 * agar shu daqiqada boshqa kassir xuddi shu gift cardni ishlatsa,
 * ko'rsatilgan raqam ESKIRGAN bo'lishi mumkin.
 *
 * HAQIQIY (yakuniy) himoya — `redeem_gift_card()` RPC ichida
 * (004-modul), u `select ... for update` bilan gift_cards qatorini
 * QULFLAYDI va balansni ATOMIK ravishda tekshirib kamaytiradi. Demak:
 * bu action faqat INFORMATIV (kassirga "necha so'm qolgan" ko'rsatish
 * uchun); RACE CONDITION HIMOYASI checkout vaqtidagi `create_pos_sale`
 * ichida, haqiqiy ishlatish nuqtasida ta'minlangan — bu yerda emas.
 */
export async function checkGiftCardBalanceAction(code: string) {
  await requireRole(['admin', 'menejer', 'kassir']);

  const parsed = z.string().min(1).safeParse(code);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('gift_cards')
    .select('code, remaining_balance, currency_code, status, expires_at')
    .eq('code', code.toUpperCase())
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return { found: false as const };

  const isExpired = !!data.expires_at && new Date(data.expires_at) < new Date();

  return {
    found: true as const,
    ...data,
    isUsable: data.status === 'active' && !isExpired && data.remaining_balance > 0,
  };
}

// =====================================================================
// XARAJATLAR
// =====================================================================

const createExpenseSchema = z.object({
  categoryId: z.string().uuid(),
  branchId: z.string().uuid().optional(),
  amount: z.number().positive(),
  currencyCode: z.string().length(3).default('UZS'),
  description: z.string().optional(),
  expenseDate: z.string().date().default(() => new Date().toISOString().slice(0, 10)),
});

/**
 * RISK: 🟡 O'rta — moliyaviy yozuv. Faqat admin/menejer.
 *
 * ⚠️ ESLATMA: agar `expenseDate` YOPILGAN moliyaviy davrga tegishli
 * bo'lsa, DB'dagi `guard_closed_period_write()` trigger (006-modul)
 * bu INSERT'ni AVTOMATIK bloklaydi — bu yerda qo'shimcha tekshiruv
 * yozilmagan, DB xatosi to'g'ridan-to'g'ri foydalanuvchiga uzatiladi.
 */
export async function createExpenseAction(input: z.input<typeof createExpenseSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = createExpenseSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('expenses')
    .insert({
      category_id: d.categoryId,
      branch_id: d.branchId ?? null,
      amount: d.amount,
      currency_code: d.currencyCode,
      description: d.description ?? null,
      expense_date: d.expenseDate,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) {
    // guard_closed_period_write trigger xatosi shu yerda ushlanadi
    throw new Error(error.message);
  }

  revalidatePath('/reports/expenses');
  return data;
}

/** ✅ YANGI QO'SHILDI (faqat o'qish) — xarajat qo'shish formasi uchun kategoriyalar ro'yxati. */
export async function listExpenseCategoriesAction() {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase.from('expense_categories').select('id, name').order('name');
  if (error) throw new Error(error.message);
  return data;
}

const listExpensesSchema = z.object({
  categoryId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
});

export async function listExpensesAction(filters: z.input<typeof listExpensesSchema> = {}) {
  await requireRole(['admin', 'menejer']);

  const parsed = listExpensesSchema.safeParse(filters);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('expenses')
    .select('*, expense_categories(name), branches(name)')
    .order('expense_date', { ascending: false });

  if (d.categoryId) query = query.eq('category_id', d.categoryId);
  if (d.branchId) query = query.eq('branch_id', d.branchId);
  if (d.fromDate) query = query.gte('expense_date', d.fromDate);
  if (d.toDate) query = query.lte('expense_date', d.toDate);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish) — bir nechta promo-kod uchun necha
// marta ishlatilgani va jami berilgan chegirma summasini bir yo'la
// olish (Promo kodlar ro'yxati uchun).
// =====================================================================
export async function getPromotionUsageCountsAction(promotionIds: string[]) {
  await requireAuth();
  if (promotionIds.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('promotion_usages')
    .select('promotion_id, discount_applied')
    .in('promotion_id', promotionIds);

  if (error) throw new Error(error.message);

  const result: Record<string, { count: number; totalDiscount: number }> = {};
  (data ?? []).forEach((row) => {
    const cur = result[row.promotion_id] ?? { count: 0, totalDiscount: 0 };
    cur.count += 1;
    cur.totalDiscount += Number(row.discount_applied);
    result[row.promotion_id] = cur;
  });
  return result;
}
