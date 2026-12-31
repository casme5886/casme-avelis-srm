'use server';

import { tokenOrFilters } from '@/lib/search';
import { formatPhoneInput } from '@/lib/phone';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, assertOwnBranch } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { uploadToR2, getR2PublicUrl } from '@/lib/utils/r2-client';
import {
  requestPriceChangeAction as _requestPriceChangeAction,
  approvePriceChangeAction as _approvePriceChangeAction,
  rejectPriceChangeAction as _rejectPriceChangeAction,
  adminSetPriceAction as _adminSetPriceAction,
  listPendingPriceRequestsAction as _listPendingPriceRequestsAction,
} from './products';

// Narx tasdiqlash oqimi allaqachon products.ts'da to'liq amalga
// oshirilgan — KOD TAKRORLANMASLIGI uchun shu yerdan qayta eksport
// qilinadi (admin.ts — bitta "admin panel" import nuqtasi bo'lishi uchun).
//
// ⚠️ MUHIM: "use server" faylida `export { x } from 'y'` (re-export)
// SINTAKSISI ISHLATILMAYDI — Next.js build vaqtida buni rad etadi
// ("Only async functions are allowed to be exported in a 'use server'
// file"). Shuning uchun ANIQ async wrapper funksiyalar yozilgan.
export async function requestPriceChangeAction(
  ...args: Parameters<typeof _requestPriceChangeAction>
) {
  return _requestPriceChangeAction(...args);
}
export async function approvePriceChangeAction(
  ...args: Parameters<typeof _approvePriceChangeAction>
) {
  return _approvePriceChangeAction(...args);
}
export async function rejectPriceChangeAction(
  ...args: Parameters<typeof _rejectPriceChangeAction>
) {
  return _rejectPriceChangeAction(...args);
}
export async function adminSetPriceAction(...args: Parameters<typeof _adminSetPriceAction>) {
  return _adminSetPriceAction(...args);
}
export async function listPendingPriceRequestsAction(
  ...args: Parameters<typeof _listPendingPriceRequestsAction>
) {
  return _listPendingPriceRequestsAction(...args);
}

const USER_ROLES = ['admin', 'menejer', 'omborchi', 'kassir', 'operator'] as const;

/**
 * Faqat requireRole(['admin']) chaqirilgandan KEYIN ishlatilishi kerak
 * bo'lgan audit-log yordamchisi.
 *
 * ✅ 009_admin_security_patches.sql qo'llanilgandan KEYIN: audit_logs
 * jadvalida admin uchun aniq INSERT policy bor ("audit_logs_insert_admin"),
 * shuning uchun bu yerda oddiy (RLS-bo'ysunuvchi) createClient()
 * ishlatiladi — service-role client ENDI KERAK EMAS.
 *
 * ⚠️ MUHIM: bu funksiya faqat requireRole(['admin']) allaqachon muvaffaqiyatli
 * o'tgandan KEYIN chaqirilishi kerak — aks holda RLS policy INSERT'ni
 * rad etadi (get_my_role() != 'admin' bo'lgani uchun).
 */
async function logAdminAudit(input: {
  tableName: string;
  recordId: string;
  action: string;
  newData?: Record<string, unknown>;
  userId: string;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from('audit_logs').insert({
    table_name: input.tableName,
    record_id: input.recordId,
    action: input.action,
    new_data: input.newData ?? null,
    user_id: input.userId,
  });

  if (error) {
    // Audit yozuvi muvaffaqiyatsiz bo'lsa ham asosiy amal (masalan rol
    // o'zgarishi) allaqachon bajarilgan bo'ladi — shuning uchun bu
    // yerda throw QILINMAYDI (audit — ikkilamchi, asosiy amalni orqaga
    // qaytarish uchun sabab emas), faqat serverga log qilinadi.
    console.error('Audit log yozishda xato:', error.message);
  }
}

// =====================================================================
// 2. ACCOUNTING PERIOD
// RISK MATRIX: open/close/reopen_accounting_period — 🟢 Past
// (RPC ichida require_admin() bor). Bu yerda ilova darajasida ham
// requireRole(['admin']) — ikki qatlamli himoya.
// =====================================================================

export async function listAccountingPeriodsAction() {
  await requireRole(['admin', 'menejer']); // RLS "accounting_periods_select" bilan mos
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('accounting_periods')
    .select('*')
    .order('period_start', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

const openPeriodSchema = z
  .object({
    periodStart: z.string().date('period_start sana formatida bo\'lishi kerak (YYYY-MM-DD)'),
    periodEnd: z.string().date('period_end sana formatida bo\'lishi kerak (YYYY-MM-DD)'),
  })
  .refine((d) => d.periodEnd > d.periodStart, {
    message: 'period_end period_start dan keyin bo\'lishi kerak',
    path: ['periodEnd'],
  });

/**
 * Ro'yxatda so'ralmagan, lekin CRUD to'liqligi uchun zarur — yangi
 * moliyaviy davr ochish (masalan yangi oy boshlanganda). Ovеrlap
 * tekshiruvi DB darajasida `EXCLUDE USING gist` orqali kafolatlangan.
 */
export async function openAccountingPeriodAction(input: z.input<typeof openPeriodSchema>) {
  const user = await requireRole(['admin']);

  const parsed = openPeriodSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase.rpc('open_accounting_period', {
    p_period_start: parsed.data.periodStart,
    p_period_end: parsed.data.periodEnd,
    p_created_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/accounting');
  return data;
}

export async function closeAccountingPeriodAction(periodId: string) {
  const user = await requireRole(['admin']);

  const parsed = z.string().uuid().safeParse(periodId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  // ✅ YANGI: davrni faqat TUGASH SANASI kelgandan keyin yopish
  // mumkin. Sabab: agar admin davrni muddatidan OLDIN yopsa, bu
  // BUTUN davr oralig'ini (masalan 16.07–31.07) DARHOL qulflab
  // qo'yadi — hatto davr hali davom etayotgan bo'lsa ham, o'sha
  // kunlarda sotuv/to'lov/xarajat yozib bo'lmay qoladi.
  const { data: period, error: fetchError } = await supabase
    .from('accounting_periods')
    .select('period_end')
    .eq('id', periodId)
    .single();
  if (fetchError) throw new Error(fetchError.message);

  const today = new Date().toISOString().slice(0, 10);
  // ✅ QATTIQLASHTIRILDI: `>=` ishlatiladi (avval `>` edi) — endi
  // davrni faqat TUGASH KUNINING O'ZI TO'LIQ TUGAGANDAN KEYIN
  // (ya'ni ertasi kunidan boshlab) yopish mumkin. Masalan davr
  // 31.07'da tugasa, 31.07'ning o'zida ham yopib bo'lmaydi — faqat
  // 1.08'dan boshlab.
  if (period.period_end >= today) {
    throw new Error(
      `Bu davrni hali yopib bo'lmaydi — u ${period.period_end} kuni TO'LIQ tugagandan keyin (ertasi kundan boshlab) yopilishi mumkin.`
    );
  }

  const { error } = await supabase.rpc('close_accounting_period', {
    p_period_id: periodId,
    p_closed_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/accounting');
}

const reopenPeriodSchema = z.object({
  periodId: z.string().uuid(),
  reason: z.string().min(5, 'sabab kamida 5 belgidan iborat bo\'lishi kerak (audit talabi)'),
});

export async function reopenAccountingPeriodAction(input: z.input<typeof reopenPeriodSchema>) {
  const user = await requireRole(['admin']);

  const parsed = reopenPeriodSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc('reopen_accounting_period', {
    p_period_id: parsed.data.periodId,
    p_reopened_by: user.id,
    p_reason: parsed.data.reason,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/accounting');
}

/**
 * "lockClosedPeriodChanges" HIMOYASI HAQIDA:
 * Bu himoya DB darajasida `guard_closed_period_write()` trigger orqali
 * — orders/payments/expenses jadvallarida — AVTOMATIK ishlaydi.
 * Ilova darajasida alohida "qulflash" action kerak emas (trigger har
 * doim ishlaydi, hatto SECURITY DEFINER RPC orqali kelgan yozuvlar
 * uchun ham). Bu yerda faqat FOYDALANUVCHI TAJRIBASI uchun — forma
 * yuborilishidan OLDIN sana yopiqligini tekshirib, ogohlantirish
 * ko'rsatish uchun yordamchi READ action beriladi.
 */
export async function checkDateLockStatusAction(dateISO: string) {
  await requireRole(['admin', 'menejer']);

  const parsed = z.string().date().safeParse(dateISO);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('accounting_periods')
    .select('*')
    .eq('status', 'closed')
    .lte('period_start', parsed.data)
    .gte('period_end', parsed.data)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return { isLocked: !!data, period: data };
}

// =====================================================================
// 3. COMPANY SETTINGS
// RISK: 🟢 Past — RPC yo'q, oddiy RLS-himoyalangan singleton jadval.
// =====================================================================

/** Barcha authenticated foydalanuvchi o'qiy oladi (RLS "settings_select"). */
export async function getCompanySettingsAction() {
  await requireRole(['admin', 'menejer', 'omborchi', 'kassir', 'operator']);
  const supabase = await createClient();

  const { data, error } = await supabase.from('company_settings').select('*').single();
  if (error) throw new Error(error.message);
  return data;
}

const updateCompanySettingsSchema = z.object({
  taxPercent: z.number().min(0).max(100).optional(),
  defaultCurrency: z.string().length(3).optional(),
  companyName: z.string().min(1).optional(),
  companyLogoUrl: z.string().url().optional(),
  companyAddress: z.string().optional(),
  companyPhone: z.string().optional(),
  taxId: z.string().optional(),
  legalEntityInfo: z.string().optional(),
  receiptQrContent: z.string().optional(),
  telegramBotToken: z.string().optional(),
  smsProviderConfig: z.record(z.unknown()).optional(),
  receiptFooterText: z.string().optional(),
  workingHours: z.string().max(120).optional(),
  mapUrl: z.string().max(500).optional(),
  catalogPublic: z.boolean().optional(),
  geoLat: z.number().min(-90).max(90).nullable().optional(),
  geoLng: z.number().min(-180).max(180).nullable().optional(),
  storeCategory: z.string().max(30).nullable().optional(),
  workingSchedule: z
    .array(z.object({ open: z.boolean(), from: z.string().regex(/^\d{2}:\d{2}$/), to: z.string().regex(/^\d{2}:\d{2}$/) }))
    .length(7)
    .nullable()
    .optional(),
});

/** RISK: 🟡 O'rta — company_name/telegram/sms kabi sozlamalar butun
 * tizimga ta'sir qiladi. Faqat admin. */
export async function updateCompanySettingsAction(
  input: z.input<typeof updateCompanySettingsSchema>
) {
  const user = await requireRole(['admin']);

  const parsed = updateCompanySettingsSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (d.taxPercent !== undefined) updatePayload.tax_percent = d.taxPercent;
  if (d.defaultCurrency !== undefined) updatePayload.default_currency = d.defaultCurrency;
  if (d.companyName !== undefined) updatePayload.company_name = d.companyName;
  if (d.companyLogoUrl !== undefined) updatePayload.company_logo_url = d.companyLogoUrl;
  if (d.companyAddress !== undefined) updatePayload.company_address = d.companyAddress;
  // Ko'rinish uchun saqlanadi: «+998 90 123 45 67»
  if (d.companyPhone !== undefined) updatePayload.company_phone = d.companyPhone ? formatPhoneInput(d.companyPhone) : d.companyPhone;
  if (d.taxId !== undefined) updatePayload.tax_id = d.taxId;
  if (d.legalEntityInfo !== undefined) updatePayload.legal_entity_info = d.legalEntityInfo;
  if (d.receiptQrContent !== undefined) updatePayload.receipt_qr_content = d.receiptQrContent;
  if (d.telegramBotToken !== undefined) updatePayload.telegram_bot_token = d.telegramBotToken;
  if (d.smsProviderConfig !== undefined) updatePayload.sms_provider_config = d.smsProviderConfig;
  if (d.receiptFooterText !== undefined) updatePayload.receipt_footer_text = d.receiptFooterText;
  if (d.workingHours !== undefined) updatePayload.working_hours = d.workingHours;
  if (d.mapUrl !== undefined) updatePayload.map_url = d.mapUrl && !/^https?:\/\//i.test(d.mapUrl) ? `https://${d.mapUrl}` : d.mapUrl;
  if (d.catalogPublic !== undefined) updatePayload.catalog_public = d.catalogPublic;
  if (d.geoLat !== undefined) updatePayload.geo_lat = d.geoLat;
  if (d.geoLng !== undefined) updatePayload.geo_lng = d.geoLng;
  if (d.workingSchedule !== undefined) updatePayload.working_schedule = d.workingSchedule;
  if (d.storeCategory !== undefined) {
    const { STORE_CATEGORY_IDS } = await import('@/lib/store-page/categories');
    updatePayload.store_category = d.storeCategory && STORE_CATEGORY_IDS.includes(d.storeCategory) ? d.storeCategory : null;
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('company_settings')
    .update(updatePayload)
    .eq('id', true)
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Audit — settings maxfiy tokenlarni o'z ichiga olishi mumkin
  // (telegram_bot_token), shuning uchun to'liq qiymatlarni EMAS, faqat
  // O'ZGARTIRILGAN MAYDON NOMLARINI log qilamiz.
  await logAdminAudit({
    tableName: 'company_settings',
    recordId: 'singleton',
    action: 'update',
    newData: { changed_fields: Object.keys(updatePayload) },
    userId: user.id,
  });

  revalidatePath('/settings');
  return data;
}

/**
 * Kompaniya logotipini Supabase Storage'ga yuklaydi va
 * company_settings.company_logo_url'ni yangilaydi.
 *
 * RISK: 🟡 O'rta. Faqat admin (Storage RLS — "company_assets_admin_insert",
 * 012-patch — buni allaqachon DB darajasida ham cheklaydi).
 */
export async function uploadCompanyLogoAction(formData: FormData) {
  const user = await requireRole(['admin']);

  const file = formData.get('logo') as File | null;
  if (!file || file.size === 0) {
    throw new Error('Fayl tanlanmagan');
  }
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
    throw new Error('Faqat PNG, JPEG, WEBP yoki SVG formatlar qo\'llab-quvvatlanadi');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Fayl hajmi 2MB dan oshmasligi kerak');
  }

  const supabase = await createClient();

  const fileExt = file.name.split('.').pop();
  const filePath = `logo-${Date.now()}.${fileExt}`;

  const { error: uploadError } = await uploadToR2(filePath, file, { contentType: file.type });

  if (uploadError) throw new Error(uploadError);

  const publicUrl = getR2PublicUrl(filePath);

  const { error: updateError } = await supabase
    .from('company_settings')
    .update({ company_logo_url: publicUrl })
    .eq('id', true);

  if (updateError) throw new Error(updateError.message);

  await logAdminAudit({
    tableName: 'company_settings',
    recordId: 'singleton',
    action: 'logo_update',
    newData: { file_path: filePath },
    userId: user.id,
  });

  revalidatePath('/settings');
  return publicUrl;
}

// =====================================================================
// INTEGRATSIYA SOZLAMALARI (extensible — 012-patch, integration_configs)
// RISK: 🟢 Past (o'qish) / 🟡 O'rta (yozish — butun tizim xabarnomalariga
// ta'sir qiladi).
// =====================================================================

export async function listIntegrationConfigsAction() {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('integration_configs')
    .select('*')
    .order('provider');

  if (error) throw new Error(error.message);
  return data;
}

const updateIntegrationConfigSchema = z.object({
  provider: z.string().min(1),
  isEnabled: z.boolean().optional(),
  config: z.record(z.unknown()).optional(),
});

/**
 * ⚠️ XAVFSIZLIK QOIDASI (012-patch izohida ham bor): `config`ga
 * HAQIQIY maxfiy kalit/token YOZILMASIN — bu faqat "yoqilganmi",
 * "chat_id", "shablon nomi" kabi NON-SECRET sozlamalar uchun. Haqiqiy
 * webhook/SMS/Telegram kalitlar .env orqali boshqariladi.
 */
export async function updateIntegrationConfigAction(
  input: z.input<typeof updateIntegrationConfigSchema>
) {
  const user = await requireRole(['admin']);

  const parsed = updateIntegrationConfigSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const updatePayload: Record<string, unknown> = { updated_by: user.id };
  if (d.isEnabled !== undefined) updatePayload.is_enabled = d.isEnabled;
  if (d.config !== undefined) updatePayload.config = d.config;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('integration_configs')
    .update(updatePayload)
    .eq('provider', d.provider)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logAdminAudit({
    tableName: 'integration_configs',
    recordId: d.provider,
    action: 'update',
    newData: { changed_fields: Object.keys(updatePayload) },
    userId: user.id,
  });

  revalidatePath('/settings');
  return data;
}
// RISK: 🟡 O'rta — bu jadval to'g'ridan-to'g'ri create_order_core()
// ichidagi chegirma tekshiruviga ta'sir qiladi (biznes-kritik).
// =====================================================================

export async function listRoleDiscountLimitsAction() {
  await requireRole(['admin', 'menejer']); // RLS "discount_limits_select" bilan mos
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('role_discount_limits')
    .select('*')
    .order('role');

  if (error) throw new Error(error.message);
  return data;
}

const updateDiscountLimitSchema = z.object({
  role: z.enum(USER_ROLES),
  maxDiscountPercent: z.number().min(0).max(100).nullable(), // null = cheklanmagan
});

/** Faqat admin — bu limitni o'zgartirish barcha kassir/operator/menejer
 * sotuvlariga darhol ta'sir qiladi. */
export async function updateRoleDiscountLimitAction(
  input: z.input<typeof updateDiscountLimitSchema>
) {
  const user = await requireRole(['admin']);

  const parsed = updateDiscountLimitSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data: oldRow } = await supabase
    .from('role_discount_limits')
    .select('max_discount_percent')
    .eq('role', parsed.data.role)
    .single();

  const { data, error } = await supabase
    .from('role_discount_limits')
    .update({ max_discount_percent: parsed.data.maxDiscountPercent })
    .eq('role', parsed.data.role)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logAdminAudit({
    tableName: 'role_discount_limits',
    recordId: parsed.data.role,
    action: 'update',
    newData: {
      role: parsed.data.role,
      old_limit: oldRow?.max_discount_percent ?? null,
      new_limit: parsed.data.maxDiscountPercent,
    },
    userId: user.id,
  });

  revalidatePath('/settings');
  return data;
}

// =====================================================================
// 5. XODIMLAR (profiles)
// RISK: 🔴 YUQORI — rol o'zgartirish yoki deaktivatsiya butun tizimga
// kirish huquqiga bevosita ta'sir qiladi. FAQAT ADMIN.
//
// ESLATMA: `listEmployeesAction` (pagination/search/filter bilan) endi
// `employees.ts`da — u yerdan import qilinsin. Bu yerda faqat
// rol/faollik o'zgarishi (eng yuqori xavfli amallar) qoldirilgan.
// =====================================================================

const updateEmployeeRoleSchema = z.object({
  employeeId: z.string().uuid(),
  newRole: z.enum(USER_ROLES),
});

export async function updateEmployeeRoleAction(input: z.input<typeof updateEmployeeRoleSchema>) {
  const user = await requireRole(['admin']);

  const parsed = updateEmployeeRoleSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  // O'zini-o'zi pasaytirib qo'yishning oldini olish (masalan yagona
  // admin o'zini "kassir" qilib qo'ysa, tizimga boshqa hech kim admin
  // sifatida kira olmay qolishi mumkin).
  // ESLATMA (009-patchdan keyin): bu tekshiruv endi IKKINCHI qatlam —
  // birinchi, yakuniy himoya `guard_admin_protection()` DB trigger
  // orqali (profiles.role/is_active UPDATE'ida avtomatik ishlaydi,
  // Server Action'ni chetlab o'tilsa ham amal qiladi). Bu yerdagi JS
  // tekshiruvi faqat tezroq va tushunarliroq xato xabari berish uchun
  // qoldirilgan — DB trigger baribir yakuniy haqiqat manbai.
  if (parsed.data.employeeId === user.id && parsed.data.newRole !== 'admin') {
    throw new Error('O\'zingizning rolingizni pasaytira olmaysiz — boshqa admin orqali o\'zgartirtiring');
  }

  const supabase = await createClient();

  const { data: oldProfile } = await supabase
    .from('profiles')
    .select('role, branch_id')
    .eq('id', parsed.data.employeeId)
    .single();

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat o'z filiali
  // xodimining rolini o'zgartira oladi.
  assertOwnBranch(user, oldProfile?.branch_id ?? null);

  const { data, error } = await supabase
    .from('profiles')
    .update({ role: parsed.data.newRole })
    .eq('id', parsed.data.employeeId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logAdminAudit({
    tableName: 'profiles',
    recordId: parsed.data.employeeId,
    action: 'role_change',
    newData: { old_role: oldProfile?.role ?? null, new_role: parsed.data.newRole },
    userId: user.id,
  });

  revalidatePath('/employees');
  return data;
}

export async function deactivateEmployeeAction(employeeId: string) {
  const user = await requireRole(['admin']);

  const parsed = z.string().uuid().safeParse(employeeId);
  if (!parsed.success) throw formatZodError(parsed.error);

  if (employeeId === user.id) {
    throw new Error('O\'zingizni deaktivatsiya qila olmaysiz');
  }

  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: target } = await supabase.from('profiles').select('branch_id').eq('id', employeeId).single();
    assertOwnBranch(user, target?.branch_id ?? null);
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ is_active: false })
    .eq('id', employeeId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logAdminAudit({
    tableName: 'profiles',
    recordId: employeeId,
    action: 'deactivate',
    newData: { is_active: false },
    userId: user.id,
  });

  revalidatePath('/employees');
  return data;
}

export async function reactivateEmployeeAction(employeeId: string) {
  const user = await requireRole(['admin']);

  const parsed = z.string().uuid().safeParse(employeeId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: target } = await supabase.from('profiles').select('branch_id').eq('id', employeeId).single();
    assertOwnBranch(user, target?.branch_id ?? null);
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ is_active: true })
    .eq('id', employeeId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logAdminAudit({
    tableName: 'profiles',
    recordId: employeeId,
    action: 'reactivate',
    newData: { is_active: true },
    userId: user.id,
  });

  revalidatePath('/employees');
  return data;
}

// =====================================================================
// DO'KON SAHIFASI (chekdagi QR) — ijtimoiy tarmoq havolalari
// =====================================================================
export async function updateStorePageAction(input: {
  bio: string;
  links: { platform: string; url: string; label?: string }[];
}): Promise<{ ok: true } | { error: string }> {
  await requireRole(['admin']);
  const { normalizeStoreUrl, STORE_PLATFORMS } = await import('@/lib/store-page/platforms');
  const allowed = new Set<string>(STORE_PLATFORMS.map((p) => p.id));
  const links = [];
  for (const l of (input.links ?? []).slice(0, 20)) {
    if (!allowed.has(l.platform)) continue;
    const url = normalizeStoreUrl(l.platform, l.url);
    if (!url) return { error: `Havola noto'g'ri: ${l.url || l.platform}` };
    links.push({ platform: l.platform, url, label: (l.label ?? '').trim().slice(0, 60) || undefined });
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from('company_settings')
    .update({ store_links: links, store_bio: (input.bio ?? '').trim().slice(0, 200) || null } as any)
    .eq('id', true);
  if (error) return { error: error.message };
  revalidatePath('/settings/receipt');
  return { ok: true };
}

/** Joriy do'konning ommaviy sahifa manzili (chekdagi QR shu manzilga olib boradi). */
export async function getStorePageUrlAction(opts?: { ignoreEnabled?: boolean }): Promise<string | null> {
  const user = await requireRole(['admin', 'menejer', 'omborchi', 'kassir', 'operator']);
  if (!user.tenantId) return null;
  const { getTenantById } = await import('@/lib/tenant/server');
  const { appUrl } = await import('@/lib/config/app-url');
  const tenant = await getTenantById(user.tenantId);
  if (!tenant?.slug) return null;
  const base = `${appUrl().replace(/\/$/, '')}/s/${tenant.slug}`;
  if (opts?.ignoreEnabled === true) return base;
  // Sahifa o'chirilgan bo'lsa ham chekdagi QR ishlayveradi — maxfiy kalit bilan.
  const supabase = await createClient();
  const { data } = await supabase.from('company_settings').select('store_page_enabled').eq('id', true).maybeSingle();
  if ((data as any)?.store_page_enabled === false) {
    const { storeQrKey } = await import('@/lib/store-page/qr-key');
    return `${base}?k=${storeQrKey(tenant.slug)}`;
  }
  return base;
}

/** Chekdagi QR do'kon sahifasini ochadimi — yoqish/o'chirish. */
export async function setStorePageEnabledAction(enabled: boolean): Promise<{ ok: true } | { error: string }> {
  await requireRole(['admin']);
  const supabase = await createClient();
  const { error } = await supabase.from('company_settings').update({ store_page_enabled: !!enabled } as any).eq('id', true);
  if (error) return { error: error.message };
  revalidatePath('/settings/receipt');
  revalidatePath('/pos');
  return { ok: true };
}

// =====================================================================
// ONLAYN DO'KON: mahsulotni katalogda ko'rsatish/yashirish
// =====================================================================
export async function listOnlineProductsAction(input: { q: string; onlyHidden: boolean; offset: number }) {
  await requireRole(['admin']);
  const supabase = await createClient();
  let query = supabase
    .from('products')
    .select('id, sku, barcode, name_i18n, sale_price, online_hidden', { count: 'exact' })
    .is('deleted_at', null)
    .eq('is_variant_parent', false)
    .order('online_hidden', { ascending: false })
    .order('created_at', { ascending: false })
    .range(Math.max(0, input.offset), Math.max(0, input.offset) + 49);
  const q = (input.q ?? '').trim().replace(/[%,()]/g, ' ').slice(0, 60);
  for (const f of tokenOrFilters(q, ['sku', 'barcode', 'name_i18n->>uz', 'name_i18n->>ru'])) query = query.or(f);
  if (input.onlyHidden) query = query.eq('online_hidden', true);
  const { data, count } = await query;
  const { count: hiddenCount } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .is('deleted_at', null)
    .eq('online_hidden', true);
  const { getCoverImagesForProductsAction } = await import('@/lib/actions/product-images');
  const covers = ((await getCoverImagesForProductsAction(((data ?? []) as any[]).map((p) => p.id)).catch(() => ({}))) ?? {}) as Record<
    string,
    { url: string } | undefined
  >;
  return {
    rows: ((data ?? []) as any[]).map((p) => ({
      id: p.id as string,
      image: covers[p.id]?.url ?? null,
      sku: p.sku as string,
      barcode: (p.barcode as string | null) ?? null,
      name: (p.name_i18n?.uz as string) ?? '—',
      price: Number(p.sale_price),
      hidden: !!p.online_hidden,
    })),
    total: count ?? 0,
    hiddenCount: hiddenCount ?? 0,
  };
}

export async function setProductsOnlineHiddenAction(ids: string[], hidden: boolean): Promise<{ ok: true } | { error: string }> {
  await requireRole(['admin']);
  const clean = (ids ?? []).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200);
  if (!clean.length) return { ok: true };
  const supabase = await createClient();
  // Variantli mahsulot yashirilsa — variantlari ham
  const { data: kids } = await supabase.from('products').select('id').in('parent_id', clean);
  const all = Array.from(new Set([...clean, ...((kids ?? []) as { id: string }[]).map((k) => k.id)]));
  const { error } = await supabase.from('products').update({ online_hidden: hidden } as any).in('id', all);
  if (error) return { error: error.message };
  return { ok: true };
}
