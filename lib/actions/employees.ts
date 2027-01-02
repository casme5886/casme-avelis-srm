'use server';

import { tokenOrFilters } from '@/lib/search';
import { stripPhone } from '@/lib/phone';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { requireRole, requireGlobalAdmin, assertOwnBranch, requireOwner } from '@/lib/auth/require-role';
import { sanitizeSearchTerm } from '@/lib/utils';
import { isValidLoginPhone, phoneToAuthEmail } from '@/lib/utils/phone-auth';

/** Xodimning kirish login'ini (Supabase Auth email) profildagi telefonga moslaydi. */
async function syncLoginToPhone(employeeId: string, phone: string | null | undefined, extra: { password?: string } = {}) {
  const adminClient = createAdminClient();
  const attrs: { email?: string; email_confirm?: boolean; password?: string } = { ...extra };
  if (phone && isValidLoginPhone(phone)) {
    attrs.email = phoneToAuthEmail(phone);
    attrs.email_confirm = true;
  }
  if (!attrs.email && !attrs.password) return;
  const { error } = await adminClient.auth.admin.updateUserById(employeeId, attrs);
  if (error) {
    if (/already|registered|exists/i.test(error.message)) {
      throw new Error("Bu telefon raqami boshqa hisobga biriktirilgan — boshqa raqam kiriting yoki o'sha hisobni o'chiring");
    }
    throw new Error(error.message);
  }
}
import { revalidatePath } from 'next/cache';
import {
  updateEmployeeRoleAction as _updateEmployeeRoleAction,
  deactivateEmployeeAction as _deactivateEmployeeAction,
  reactivateEmployeeAction as _reactivateEmployeeAction,
} from './admin';

const USER_ROLES = ['admin', 'menejer', 'omborchi', 'kassir', 'operator'] as const;

// =====================================================================
// O'QISH — PAGINATION + SEARCH + FILTER
// RISK: 🟢 Past. RLS "profiles_select": admin hammasini ko'radi,
// boshqalar faqat o'zinikini — shuning uchun bu action MA'NOLI FAQAT
// admin uchun (boshqa rol chaqirsa, RLS orqali bo'sh/1-qatorli natija
// qaytaradi, xato bermaydi).
// =====================================================================

const listEmployeesSchema = z.object({
  searchTerm: z.string().optional(),
  role: z.enum(USER_ROLES).optional(),
  branchId: z.string().uuid().optional(),
  isActive: z.boolean().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
  sortBy: z.enum(['name', 'role']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

export async function listEmployeesAction(input: z.input<typeof listEmployeesSchema> = {}) {
  const user = await requireRole(['admin']);

  const parsed = listEmployeesSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi (branch_id bor admin)
  // faqat O'Z filiali xodimlarini ko'radi — client'dan kelgan
  // `branchId` filtri e'tiborga olinmaydi (boshqa filialni "so'rab"
  // ko'ra olmasligi uchun).
  const effectiveBranchId = user.branchId ?? d.branchId;

  const supabase = await createClient();

  // ✅ YANGI: commission_percent/monthly_salary ham qo'shildi (KPI
  // ustuni uchun) — mavjud maydonlarga tegilmadi, faqat kengaytirildi.
  let query = supabase
    .from('profiles')
    .select(
      'id, full_name, phone, role, branch_id, till_id, is_active, created_at, commission_percent, monthly_salary, branches(name), tills(name)',
      { count: 'exact' }
    )
    .eq('is_superadmin', false)
    .order(d.sortBy === 'role' ? 'role' : 'full_name', { ascending: d.sortDir !== 'desc' });

  if (d.searchTerm) {
    for (const f of tokenOrFilters(sanitizeSearchTerm(d.searchTerm), ['full_name', 'phone'])) query = query.or(f);
  }
  if (d.role) query = query.eq('role', d.role);
  if (effectiveBranchId) query = query.eq('branch_id', effectiveBranchId);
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

export async function getEmployeeByIdAction(employeeId: string) {
  const user = await requireRole(['admin']);

  const parsed = z.string().uuid().safeParse(employeeId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('profiles')
    .select('*, branches(id, name), tills(id, name)')
    .eq('id', employeeId)
    .single();

  if (error) throw new Error('Xodim topilmadi');
  // ✅ FILIAL CHEKLOVI: boshqa filial xodimining profilini ID orqali
  // to'g'ridan-to'g'ri ochib ko'rishning oldini oladi.
  assertOwnBranch(user, data.branch_id);
  return data;
}

// =====================================================================
// XODIM YARATISH
// RISK: 🔴 YUQORI — yangi tizim foydalanuvchisi yaratadi (Supabase
// Auth + profiles). FAQAT ADMIN.
//
// ⚠️ ARXITEKTURA ESLATMASI: bu action `createAdminClient()`
// (service-role) ishlatadi. Bu — oldingi patchlarda o'rnatilgan "faqat
// webhook/cron" qoidasidan YAGONA ONGLI CHETLANISH: Supabase Auth
// Admin API (`auth.admin.createUser`) FAQAT service-role kaliti bilan
// ishlaydi — bu bizning RLS arxitekturamizga bog'liq emas, Supabase
// platformasining o'zining talabi. Shuning uchun bu yerda service-role
// ishlatish RLS'ni "aylanib o'tish" emas, balki yagona texnik yo'l.
// =====================================================================

const createEmployeeSchema = z.object({
  // ✅ Endi EMAIL emas, TELEFON RAQAMI orqali kirish tizimi ishlatiladi
  // — xodim yaratishda email so'ralmaydi, faqat telefon (bu tizimga
  // kirish identifikatori bo'ladi, phoneToAuthEmail() orqali Supabase
  // uchun ichki sintetik email'ga aylantiriladi).
  phone: z.string().refine(isValidLoginPhone, 'telefon raqami noto\'g\'ri formatda (kamida 9 ta raqam)'),
  password: z.string().min(8, 'parol kamida 8 belgi bo\'lishi kerak'),
  fullName: z.string().min(2, 'ism kamida 2 belgi bo\'lishi kerak'),
  role: z.enum(USER_ROLES),
  branchId: z.string().uuid().optional(),
  tillId: z.string().uuid().optional(),
  // ✅ YANGI: har bir sotuvdan qoladigan KPI foizi va oylik maosh.
  commissionPercent: z.number().min(0).max(100).optional(),
  monthlySalary: z.number().min(0).optional(),
  canWholesale: z.boolean().optional(),
  canManageShift: z.boolean().optional(),
  canWriteOff: z.boolean().optional(),
  canSeeCost: z.boolean().optional(),
});

export async function createEmployeeAction(input: z.input<typeof createEmployeeSchema>) {
  const admin = await requireOwner();

  const parsed = createEmployeeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat O'Z FILIALIGA xodim
  // qo'sha oladi — boshqa filialni (yoki "filialsiz" = global huquqni)
  // tanlashga urinishi e'tiborga olinmaydi, majburan o'z filialiga
  // biriktiriladi.
  if (admin.branchId !== null) {
    d.branchId = admin.branchId;
  }

  if (d.tillId && !d.branchId) {
    throw new Error('till_id belgilanganda branch_id ham tanlanishi shart');
  }

  const adminClient = createAdminClient(admin.tenantId);

  // ✅ Telefon raqami — kirish identifikatori. Supabase Auth email
  // talab qilgani uchun sintetik email'ga aylantiriladi (foydalanuvchi
  // buni hech qachon ko'rmaydi/ishlatmaydi — faqat telefon + parol).
  const authEmail = phoneToAuthEmail(d.phone);

  // 1) Supabase Auth foydalanuvchisini yaratish
  const { data: authUser, error: authError } = await adminClient.auth.admin.createUser({
    email: authEmail,
    password: d.password,
    email_confirm: true, // ichki xodim — email tasdiqlash oqimi shart emas
  });

  if (authError || !authUser.user) {
    throw new Error(authError?.message ?? 'Foydalanuvchi yaratishda xato');
  }

  // 2) profiles qatorini yaratish (till/branch trigger orqali
  //    guard_profile_till_branch_match() bilan tekshiriladi)
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .insert({
      id: authUser.user.id,
      full_name: d.fullName,
      phone: stripPhone(d.phone),
      role: d.role,
      branch_id: d.branchId ?? null,
      till_id: d.tillId ?? null,
      is_active: true,
      commission_percent: d.commissionPercent ?? 0,
      monthly_salary: d.monthlySalary ?? 0,
      can_wholesale: d.canWholesale ?? false,
      can_see_cost: d.canSeeCost ?? false,
      can_manage_shift: d.canManageShift ?? false,
      can_write_off: d.canWriteOff ?? false,
    })
    .select()
    .single();

  if (profileError) {
    // Compensating action — auth user yetim qolmasligi uchun
    await adminClient.auth.admin.deleteUser(authUser.user.id);
    throw new Error(profileError.message);
  }

  await adminClient.from('audit_logs').insert({
    table_name: 'profiles',
    record_id: profile.id,
    action: 'insert',
    new_data: { phone: d.phone, role: d.role, full_name: d.fullName },
    user_id: admin.id,
  });

  revalidatePath('/employees');
  return profile;
}

// =====================================================================
// TAHRIRLASH / FILIAL-KASSA BIRIKTIRISH
// RISK: 🟢 Past (asosiy ma'lumot) / 🔴 Yuqori (rol/faollik — admin.ts'da)
// =====================================================================

const updateEmployeeSchema = z.object({
  employeeId: z.string().uuid(),
  fullName: z.string().min(2).optional(),
  phone: z.string().optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
  monthlySalary: z.number().min(0).optional(),
  canWholesale: z.boolean().optional(),
  canManageShift: z.boolean().optional(),
  canWriteOff: z.boolean().optional(),
  canSeeCost: z.boolean().optional(),
});

export async function updateEmployeeAction(input: z.input<typeof updateEmployeeSchema>) {
  const user = await requireOwner();

  const parsed = updateEmployeeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { employeeId, ...rest } = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (rest.fullName !== undefined) updatePayload.full_name = rest.fullName;
  if (rest.phone !== undefined) updatePayload.phone = rest.phone;
  if (rest.commissionPercent !== undefined) updatePayload.commission_percent = rest.commissionPercent;
  if (rest.monthlySalary !== undefined) updatePayload.monthly_salary = rest.monthlySalary;
  if (rest.canWholesale !== undefined) updatePayload.can_wholesale = rest.canWholesale;
  if (rest.canSeeCost !== undefined) updatePayload.can_see_cost = rest.canSeeCost;
  if (rest.canManageShift !== undefined) updatePayload.can_manage_shift = rest.canManageShift;
  if (rest.canWriteOff !== undefined) updatePayload.can_write_off = rest.canWriteOff;

  const supabase = await createClient();

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat o'z filiali
  // xodimini tahrirlay oladi.
  if (user.branchId !== null) {
    const { data: target } = await supabase.from('profiles').select('branch_id').eq('id', employeeId).single();
    assertOwnBranch(user, target?.branch_id ?? null);
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', employeeId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  if (rest.phone !== undefined && rest.phone) await syncLoginToPhone(employeeId, rest.phone);

  await supabase.from('audit_logs').insert({
    table_name: 'profiles',
    record_id: employeeId,
    action: 'update',
    new_data: { changed_fields: Object.keys(updatePayload) },
    user_id: user.id,
  });

  revalidatePath('/employees');
  revalidatePath(`/employees/${employeeId}`);
  return data;
}

const assignBranchTillSchema = z.object({
  employeeId: z.string().uuid(),
  branchId: z.string().uuid().nullable(),
  tillId: z.string().uuid().nullable(),
});

/**
 * Talab #2: "Har bir kassir faqat o'z till_id va branch_id ga
 * biriktirilgan bo'lsin". Mosligi endi DB darajasida ham
 * (`guard_profile_till_branch_match` trigger, 012-patch) tekshiriladi
 * — bu action shunchaki UPDATE qiladi, trigger noto'g'ri kombinatsiyani
 * avtomatik rad etadi.
 */
export async function assignBranchTillAction(input: z.input<typeof assignBranchTillSchema>) {
  const user = await requireOwner();

  const parsed = assignBranchTillSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi (a) faqat o'z filiali
  // xodimini qayta biriktira oladi, (b) xodimni boshqa filialga yoki
  // "filialsiz" (global) holatga o'tkaza olmaydi — majburan o'z
  // filialiga qaytariladi.
  if (user.branchId !== null) {
    const { data: target } = await supabase.from('profiles').select('branch_id').eq('id', d.employeeId).single();
    assertOwnBranch(user, target?.branch_id ?? null);
    d.branchId = user.branchId;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ branch_id: d.branchId, till_id: d.tillId })
    .eq('id', d.employeeId)
    .select()
    .single();

  if (error) throw new Error(error.message); // trigger xatosi ham shu yerda ushlanadi

  await supabase.from('audit_logs').insert({
    table_name: 'profiles',
    record_id: d.employeeId,
    action: 'branch_till_assignment',
    new_data: { branch_id: d.branchId, till_id: d.tillId },
    user_id: user.id,
  });

  revalidatePath('/employees');
  revalidatePath(`/employees/${d.employeeId}`);
  return data;
}

// =====================================================================
// PAROLNI TIKLASH
// RISK: 🔴 YUQORI — boshqa foydalanuvchining kirish huquqiga bevosita
// ta'sir qiladi. FAQAT ADMIN. Xuddi createEmployeeAction kabi,
// service-role Supabase Auth Admin API talabi tufayli ishlatiladi.
// =====================================================================

const resetPasswordSchema = z.object({
  employeeId: z.string().uuid(),
  newPassword: z.string().min(8, 'parol kamida 8 belgi bo\'lishi kerak'),
});

export async function resetEmployeePasswordAction(input: z.input<typeof resetPasswordSchema>) {
  const admin = await requireOwner();

  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  // ✅ Faqat O'Z do'konining xodimi (boshqa do'kon/superadmin hisobiga tegib bo'lmaydi).
  const adminClient = createAdminClient();
  const { data: target } = await adminClient
    .from('profiles')
    .select('branch_id, tenant_id, is_superadmin, phone')
    .eq('id', parsed.data.employeeId)
    .maybeSingle();
  if (!target || !admin.tenantId || (target as any).tenant_id !== admin.tenantId || (target as any).is_superadmin) {
    throw new Error('Xodim topilmadi');
  }
  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat o'z filiali
  // xodimining parolini tiklay oladi.
  if (admin.branchId !== null) assertOwnBranch(admin, (target as any).branch_id ?? null);

  // Parol bilan birga kirish login'i ham profildagi telefonga moslanadi — aks holda
  // raqam keyin o'zgartirilgan xodim yangi parol bilan ham kira olmaydi.
  await syncLoginToPhone(parsed.data.employeeId, (target as any).phone, { password: parsed.data.newPassword });

  await adminClient.from('audit_logs').insert({
    table_name: 'profiles',
    record_id: parsed.data.employeeId,
    action: 'password_reset',
    new_data: null, // parolning o'zi hech qachon audit'ga yozilmaydi
    user_id: admin.id,
  });
}

// =====================================================================
// TELEFON ORQALI KIRISHGA O'TKAZISH
// RISK: 🔴 YUQORI — xodimning tizimga kirish identifikatorini
// o'zgartiradi (Supabase Auth email). Eski (email-asosli) hisoblarni
// yangi telefon-asosli kirish tizimiga bir martalik o'tkazish uchun.
// Xodimning profilida telefon raqami bo'lishi SHART — bo'lmasa avval
// "Asosiy ma'lumot" bo'limida telefon kiritilishi kerak.
// =====================================================================

const enablePhoneLoginSchema = z.object({
  employeeId: z.string().uuid(),
});

export async function enablePhoneLoginAction(input: z.input<typeof enablePhoneLoginSchema>) {
  const admin = await requireOwner();

  const parsed = enablePhoneLoginSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();
  const { data: target } = await supabase
    .from('profiles')
    .select('branch_id, phone')
    .eq('id', parsed.data.employeeId)
    .single();

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat o'z filiali
  // xodimining kirish usulini o'zgartira oladi.
  if (admin.branchId !== null) {
    assertOwnBranch(admin, target?.branch_id ?? null);
  }

  if (!target?.phone || !isValidLoginPhone(target.phone)) {
    throw new Error('Avval xodimning telefon raqamini "Asosiy ma\'lumot" bo\'limida kiriting');
  }

  const authEmail = phoneToAuthEmail(target.phone);
  const adminClient = createAdminClient();

  const { error } = await adminClient.auth.admin.updateUserById(parsed.data.employeeId, {
    email: authEmail,
    email_confirm: true,
  });

  if (error) throw new Error(error.message);

  await adminClient.from('audit_logs').insert({
    table_name: 'profiles',
    record_id: parsed.data.employeeId,
    action: 'phone_login_enabled',
    new_data: { phone: target.phone },
    user_id: admin.id,
  });

  revalidatePath(`/employees/${parsed.data.employeeId}`);
  return { ok: true };
}

// =====================================================================
// PIN KOD BOSHQARUVI (talab #1, #3)
// RISK: 🟡 O'rta — DB darajasida to'liq himoyalangan (set_employee_pin
// o'zi ichida "faqat admin yoki o'zi" tekshiruvini bajaradi — bu
// loyihadagi kam sonli DEFINER funksiyalardan biri bo'lib, ICHKI ROL
// TEKSHIRUVIGA EGA).
// =====================================================================

const pinSchema = z.object({
  employeeId: z.string().uuid(),
  newPin: z.string().regex(/^[0-9]{4,6}$/, 'PIN 4-6 xonali raqam bo\'lishi kerak'),
});

/** Admin — istalgan xodim uchun PIN o'rnatadi/tiklaydi. */
export async function resetEmployeePinAction(input: z.input<typeof pinSchema>) {
  const admin = await requireOwner();

  const parsed = pinSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat o'z filiali
  // xodimining PIN kodini tiklay oladi.
  if (admin.branchId !== null) {
    const { data: target } = await supabase
      .from('profiles')
      .select('branch_id')
      .eq('id', parsed.data.employeeId)
      .single();
    assertOwnBranch(admin, target?.branch_id ?? null);
  }

  const { error } = await supabase.rpc('set_employee_pin', {
    p_employee_id: parsed.data.employeeId,
    p_new_pin: parsed.data.newPin,
    p_changed_by: admin.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/employees/${parsed.data.employeeId}`);
}

/** Xodim — o'zining PIN kodini o'rnatadi (birinchi marta yoki o'zgartirish). */
export async function setMyPinAction(newPin: string) {
  const user = await requireRole(['admin', 'menejer', 'omborchi', 'kassir', 'operator']);

  const parsed = z.string().regex(/^[0-9]{4,6}$/).safeParse(newPin);
  if (!parsed.success) throw new Error('PIN 4-6 xonali raqam bo\'lishi kerak');

  const supabase = await createClient();

  const { error } = await supabase.rpc('set_employee_pin', {
    p_employee_id: user.id,
    p_new_pin: parsed.data,
    p_changed_by: user.id,
  });

  if (error) throw new Error(error.message);
}

/** POS'da tezkor identifikatsiya uchun — PIN to'g'riligini tekshiradi. */
export async function verifyPinAction(employeeId: string, pin: string) {
  await requireRole(['admin', 'menejer', 'kassir']);

  const supabase = await createClient();

  const { data, error } = await supabase.rpc('verify_employee_pin', {
    p_employee_id: employeeId,
    p_pin: pin,
  });

  if (error) throw new Error(error.message);
  return data as boolean;
}

export async function listBranchesAction() {
  const user = await requireRole(['admin']);
  const supabase = await createClient();

  let query = supabase.from('branches').select('id, name').order('name');
  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi dropdown'da faqat o'z
  // filialini ko'radi (xodim qo'shish/biriktirishda boshqa do'konni
  // "tanlay olmasligi" uchun).
  if (user.branchId !== null) query = query.eq('id', user.branchId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// ✅ YANGI QO'SHILDI — Filiallarni boshqarish (yaratish/tahrirlash/
// to'liq ro'yxat). Faqat admin. Mavjud `listBranchesAction()`ga
// TEGILMADI (u boshqa joylarda oddiy dropdown uchun ishlatiladi).
// =====================================================================

export async function listAllBranchesAction() {
  await requireGlobalAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('branches')
    .select('id, name, address, phone, is_active')
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

const createBranchSchema = z.object({
  name: z.string().min(2, 'nomi kamida 2 belgi bo\'lishi kerak'),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export async function createBranchAction(input: z.input<typeof createBranchSchema>) {
  await requireGlobalAdmin();

  const parsed = createBranchSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('branches')
    .insert({ name: d.name, address: d.address ?? null, phone: d.phone ? stripPhone(d.phone) : null, is_active: true })
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath('/settings');
  return data;
}

const updateBranchSchema = z.object({
  branchId: z.string().uuid(),
  name: z.string().min(2).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function updateBranchAction(input: z.input<typeof updateBranchSchema>) {
  await requireGlobalAdmin();

  const parsed = updateBranchSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { branchId, ...rest } = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (rest.name !== undefined) updatePayload.name = rest.name;
  if (rest.address !== undefined) updatePayload.address = rest.address;
  if (rest.phone !== undefined) updatePayload.phone = rest.phone;
  if (rest.isActive !== undefined) updatePayload.is_active = rest.isActive;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('branches')
    .update(updatePayload)
    .eq('id', branchId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath('/settings');
  return data;
}

export async function listTillsByBranchAction(branchId: string) {
  const user = await requireRole(['admin']);

  const parsed = z.string().uuid().safeParse(branchId);
  if (!parsed.success) throw formatZodError(parsed.error);
  assertOwnBranch(user, branchId);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('tills')
    .select('id, name')
    .eq('branch_id', branchId)
    .is('owner_profile_id', null)
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

/** Barcha kassalar (filial nomi bilan) — Sozlamalar > Filiallar sahifasida
 * har bir filialning kassalarini bittada ko'rsatish uchun (N ta alohida
 * so'rov o'rniga). Faqat admin. */
export async function listAllTillsAction() {
  await requireGlobalAdmin();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('tills')
    .select('id, name, branch_id, is_active')
    .is('owner_profile_id', null)
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

const createTillSchema = z.object({
  branchId: z.string().uuid(),
  name: z.string().min(1, 'kassa nomi kiritilishi shart'),
});

/** ✅ YANGI: yangi do'kon ochilganda, o'sha filial uchun kamida bitta
 * kassa kerak bo'ladi (aks holda kassirlar/boshqaruvchilar POS'ga
 * kira olmaydi — profiles.till_id bo'sh qoladi). Ilgari kassalar faqat
 * to'g'ridan-to'g'ri bazada seed qilingan edi, UI orqali yaratib
 * bo'lmas edi. */
export async function createTillAction(input: z.input<typeof createTillSchema>) {
  await requireGlobalAdmin();

  const parsed = createTillSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('tills')
    .insert({ branch_id: d.branchId, name: d.name, is_active: true })
    .select('id, name, branch_id, is_active')
    .single();

  if (error) throw new Error(error.message);
  revalidatePath('/settings');
  return data;
}

// =====================================================================
// FAOLLASHTIRISH / DEAKTIVATSIYA / ROL O'ZGARTIRISH
// ESLATMA: bu uchtasi admin.ts'da allaqachon yozilgan (oxirgi admin
// himoyasi trigger bilan, 009-patch). Shu yerda TAKROR yozmasdan,
// qayta eksport qilamiz — DRY.
// =====================================================================
// ESLATMA: bu uchtasi admin.ts'da allaqachon yozilgan (oxirgi admin
// himoyasi trigger bilan, 009-patch). Shu yerda TAKROR yozmasdan,
// ANIQ async wrapper orqali qayta eksport qilamiz — DRY. ("use server"
// faylida `export {x} from 'y'` re-export sintaksisi Next.js build
// vaqtida rad etiladi, shuning uchun wrapper kerak.)
export async function updateEmployeeRoleAction(
  ...args: Parameters<typeof _updateEmployeeRoleAction>
) {
  await requireOwner();
  return _updateEmployeeRoleAction(...args);
}
export async function deactivateEmployeeAction(
  ...args: Parameters<typeof _deactivateEmployeeAction>
) {
  await requireOwner();
  return _deactivateEmployeeAction(...args);
}
export async function reactivateEmployeeAction(
  ...args: Parameters<typeof _reactivateEmployeeAction>
) {
  await requireOwner();
  return _reactivateEmployeeAction(...args);
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish) — Xodimlar ro'yxatida "shu oylik
// savdo" ustuni uchun. Mavjud `get_employee_performance_report` RPC'ni
// qayta ishlatadi (o'zgartirilmagan), faqat natijani xodim ID bo'yicha
// xaritaga aylantiradi.
// =====================================================================
export async function getEmployeeMonthSalesMapAction() {
  await requireRole(['admin']);
  const supabase = await createClient();

  // Toshkent vaqti (UTC+5) bo'yicha joriy oy
  const tz = new Date(Date.now() + 5 * 3600_000);
  const monthStart = `${tz.toISOString().slice(0, 7)}-01`;
  const today = tz.toISOString().slice(0, 10);

  const { data, error } = await supabase.rpc('get_employee_performance_report', {
    p_from_date: monthStart,
    p_to_date: today,
    p_limit: 200,
    p_offset: 0,
  });

  if (error) throw new Error(error.message);

  const map: Record<string, number> = {};
  (data ?? []).forEach((row: any) => {
    map[row.employee_id] = Number(row.total_sales);
  });
  return map;
}

// =====================================================================
// ✅ YANGI QO'SHILDI — Oylik KPI/maosh hisob-kitobini "suratga olish"
// (snapshot) va doimiy saqlash, xodim tarixida ko'rsatish uchun.
// =====================================================================

const calculatePayrollSchema = z.object({
  periodStart: z.string(),
  periodEnd: z.string(),
});

/**
 * Berilgan davr uchun BARCHA faol xodimlarning savdo summasini,
 * KPI bonusini va maoshini hisoblab, natijani DOIMIY yozuv sifatida
 * saqlaydi. Xodimning joriy commission_percent/monthly_salary'i shu
 * lahzada "suratga olinadi" — keyinchalik bu qiymatlar o'zgarsa ham,
 * saqlangan yozuv o'zgarmaydi (haqiqiy moliyaviy hisobot kabi).
 */
export async function calculateMonthlyPayrollAction(input: z.input<typeof calculatePayrollSchema>) {
  const user = await requireRole(['admin']);

  const parsed = calculatePayrollSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data: activeEmployees, error: empError } = await supabase
    .from('profiles')
    .select('id, commission_percent, monthly_salary')
    .eq('is_active', true)
    .eq('is_superadmin', false);
  if (empError) throw new Error(empError.message);

  const { data: orders, error: ordersError } = await supabase
    .from('orders')
    .select('cashier_id, total_amount')
    .eq('status', 'completed')
    // Toshkent vaqti bo'yicha: oyning 1-kuni 00:00 dan oxirgi kuni 23:59 gacha
    .gte('created_at', `${d.periodStart}T00:00:00+05:00`)
    .lte('created_at', `${d.periodEnd}T23:59:59.999+05:00`);
  if (ordersError) throw new Error(ordersError.message);

  const salesByEmployee: Record<string, { total: number; count: number }> = {};
  (orders ?? []).forEach((o: any) => {
    if (!o.cashier_id) return;
    const cur = salesByEmployee[o.cashier_id] ?? { total: 0, count: 0 };
    cur.total += Number(o.total_amount);
    cur.count += 1;
    salesByEmployee[o.cashier_id] = cur;
  });

  const rows = (activeEmployees ?? []).map((emp: any) => {
    const sales = salesByEmployee[emp.id] ?? { total: 0, count: 0 };
    const commissionPercent = Number(emp.commission_percent ?? 0);
    const monthlySalary = Number(emp.monthly_salary ?? 0);
    const kpiBonus = Math.round(sales.total * (commissionPercent / 100) * 100) / 100;
    return {
      employee_id: emp.id,
      period_start: d.periodStart,
      period_end: d.periodEnd,
      calculated_by: user.id,
      total_sales: sales.total,
      order_count: sales.count,
      commission_percent: commissionPercent,
      kpi_bonus: kpiBonus,
      monthly_salary: monthlySalary,
      total_pay: monthlySalary + kpiBonus,
    };
  });

  if (rows.length === 0) return { inserted: 0 };

  const { error: insertError } = await supabase.from('employee_payroll_history').insert(rows);
  if (insertError) throw new Error(insertError.message);

  revalidatePath('/employees');
  return { inserted: rows.length };
}

/** Bitta xodim uchun to'liq to'lov tarixi (eng yangisidan eskisiga). */
export async function getEmployeePayrollHistoryAction(employeeId: string) {
  await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(employeeId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('employee_payroll_history')
    .select('*')
    .eq('employee_id', employeeId)
    .order('calculated_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

/** Har bir xodim uchun ENG OXIRGI hisoblangan sana (Xodimlar ro'yxati uchun). */
export async function getLastPayrollCalculationMapAction() {
  await requireRole(['admin']);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('employee_payroll_history')
    .select('employee_id, calculated_at')
    .order('calculated_at', { ascending: false });

  if (error) throw new Error(error.message);

  const map: Record<string, string> = {};
  (data ?? []).forEach((row) => {
    if (!map[row.employee_id]) map[row.employee_id] = row.calculated_at;
  });
  return map;
}

// =====================================================================
// ✅ YANGI: KASSALARNI BOSHQARISH (Sozlamalar → Kassalar)
// Nomini o'zgartirish, yoqish/o'chirish, o'chirib tashlash.
// O'chirib tashlash faqat kassada hech qachon smena/sotuv bo'lmagan va
// hech kim biriktirilmagan bo'lsa ruxsat etiladi — aks holda tarixiy
// hisobotlar buzilmasligi uchun faqat "o'chirilgan" (nofaol) qilinadi.
// =====================================================================
const updateTillSchema = z.object({
  tillId: z.string().uuid(),
  name: z.string().trim().min(1).max(60).optional(),
  isActive: z.boolean().optional(),
});

// Bu ikki action xatoni `throw` qilmaydi, `{ error }` qaytaradi: production'da
// Next.js tashlangan xato matnini yashiradi, foydalanuvchi esa aniq sababni ko'rishi kerak.
export async function updateTillAction(input: z.input<typeof updateTillSchema>): Promise<{ error?: string }> {
  await requireGlobalAdmin();
  const parsed = updateTillSchema.safeParse(input);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };
  const d = parsed.data;

  const patch: Record<string, unknown> = {};
  if (d.name !== undefined) patch.name = d.name;
  if (d.isActive !== undefined) patch.is_active = d.isActive;

  const supabase = await createClient();
  const { data: updated, error } = await supabase.from('tills').update(patch).eq('id', d.tillId).select('id');
  if (error) return { error: error.message };
  if (!updated || updated.length === 0) return { error: "O'zgartirish saqlanmadi (ruxsat yo'q)" };
  revalidatePath('/settings/tills');
  revalidatePath('/pos');
  return {};
}

export async function deleteTillAction(tillId: string): Promise<{ error?: string }> {
  await requireGlobalAdmin();
  const parsed = z.string().uuid().safeParse(tillId);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };

  const supabase = await createClient();
  const [shifts, orders, staff] = await Promise.all([
    supabase.from('shifts').select('id', { count: 'exact', head: true }).eq('till_id', tillId),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('till_id', tillId),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('till_id', tillId),
  ]);
  if ((shifts.count ?? 0) > 0 || (orders.count ?? 0) > 0) {
    return { error: "Bu kassada smena yoki sotuvlar bo'lgan — o'chirib bo'lmaydi. O'ng tomondagi almashtirgich bilan o'chirib qo'ying." };
  }
  if ((staff.count ?? 0) > 0) {
    return { error: "Bu kassaga xodim biriktirilgan — avval xodimni boshqa kassaga o'tkazing." };
  }

  // tills jadvalida DELETE uchun RLS qoidasi yo'q (ataylab) — shuning uchun
  // tekshiruvlardan keyin service-role orqali o'chiriladi va natija tasdiqlanadi.
  const me = await getCurrentUser();
  const { data: removed, error } = await createAdminClient(me?.tenantId)
    .from('tills')
    .delete()
    .eq('id', tillId)
    .eq('tenant_id', me?.tenantId ?? '')
    .select('id');
  if (error) return { error: error.message };
  if (!removed || removed.length === 0) return { error: "Kassa o'chirilmadi" };
  revalidatePath('/settings/tills');
  revalidatePath('/pos');
  return {};
}

// =====================================================================
// KASSALAR REJIMI: o'chirilsa — har bir xodim o'z shaxsiy kassasida sotadi
// =====================================================================
export async function setUseTillsAction(on: boolean): Promise<{ error?: string }> {
  await requireGlobalAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from('company_settings').update({ use_tills: !!on }).eq('id', true);
  if (error) return { error: error.message };
  revalidatePath('/settings/tills');
  revalidatePath('/pos');
  revalidatePath('/employees/new');
  return {};
}

export async function getUseTillsAction(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from('company_settings').select('use_tills').maybeSingle();
  return (data as { use_tills?: boolean } | null)?.use_tills !== false;
}
