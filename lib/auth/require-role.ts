import { getCurrentUser, type CurrentUser, type UserRole } from './get-current-user';

export class UnauthorizedError extends Error {
  constructor() {
    super('Tizimga kirish talab qilinadi');
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  constructor(allowed: UserRole[], actual: UserRole) {
    super(
      `Bu amal uchun ruxsat yo'q. Kerakli rol: ${allowed.join(', ')}. Sizning rolingiz: ${actual}`
    );
    this.name = 'ForbiddenError';
  }
}

/**
 * HAR BIR Server Action / Route Handler ICHIDA, eng birinchi qatorda
 * chaqiriladigan tekshiruv. Markaziy middleware ATAYLAB ishlatilmaydi —
 * shu orqali har bir amal uchun aniq qaysi rollarga ruxsat berilgani
 * o'sha faylning o'zida ko'rinib turadi (risk-matrix bilan 1:1 mos).
 *
 * Misol:
 *   const user = await requireRole(['admin', 'omborchi']);
 *   // ... shu yerdan keyin user.id, user.role ishonchli
 *
 * DIQQAT: bu funksiya faqat ILOVA darajasidagi birinchi qatlam.
 * Supabase RPC'lar SECURITY DEFINER bo'lgani uchun RLS'ni bypass qiladi —
 * shuning uchun bu tekshiruv HAR BIR yuqori xavfli RPC chaqiruvidan
 * OLDIN, mustasnosiz bajarilishi SHART (risk-matrix'dagi 🔴/🟡 funksiyalar
 * uchun ayniqsa muhim).
 */
export async function requireRole(allowed: UserRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new UnauthorizedError();
  }

  if (!allowed.includes(user.role)) {
    throw new ForbiddenError(allowed, user.role);
  }

  return user;
}

/**
 * Faqat "tizimga kirgan bo'lsin" tekshiruvi kerak bo'lgan, lekin
 * rol cheklovi bo'lmagan amallar uchun (masalan barcha rollar o'qiy
 * oladigan sahifalar).
 */
export async function requireAuth(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}

/**
 * ✅ YANGI: FILIAL BO'YICHA CHEKLASH ("qaysi omborga biriktirilsa,
 * o'shani ko'ra olsin" talabi).
 *
 * `profiles.branch_id === null` — GLOBAL huquq (masalan asosiy hisob —
 * egasi). Bunday foydalanuvchi HAMMA filial/ombor ma'lumotini ko'radi.
 *
 * `profiles.branch_id !== null` — FAQAT O'Z FILIALI (do'koni) bilan
 * cheklangan — boshqa filialga tegishli yozuvlarni na ko'ra, na
 * o'zgartira oladi (hatto roli "admin" bo'lsa ham — rol FAOLIYAT
 * turini, branch_id esa QAYSI DO'KON ekanligini belgilaydi).
 *
 * Bu ikkita yordamchidan iborat:
 *   - `assertOwnBranch()` — bitta yozuvning filialini tekshiradi
 *     (masalan bitta xodim profili, bitta ombor).
 *   - `BranchScopeError` — shu tekshiruv muvaffaqiyatsiz bo'lganda.
 *
 * MUHIM: bu FAQAT ilova (Server Action) darajasidagi himoya — RLS yoki
 * SECURITY DEFINER funksiyalar ICHIDA emas. Shuning uchun har bir yangi
 * filial-sezgir action'da ANIQ chaqirilishi SHART (markaziy middleware
 * yo'q — requireRole() bilan bir xil falsafa).
 */
export class BranchScopeError extends Error {
  constructor() {
    super('Bu yozuv sizning do\'koningizga (filialingizga) tegishli emas');
    this.name = 'BranchScopeError';
  }
}

/**
 * `targetBranchId` chaqiruvchining o'z filialiga (`user.branchId`) mos
 * kelishini tekshiradi. Global foydalanuvchi (`user.branchId === null`)
 * uchun har doim o'tadi. `targetBranchId === null` (filialga
 * biriktirilmagan yozuv) holatida filial-cheklangan chaqiruvchiga
 * har doim RAD ETILADI — noaniq egalik xavfsiz tomonga hal qilinadi.
 */
export function assertOwnBranch(user: CurrentUser, targetBranchId: string | null): void {
  if (user.branchId === null) return;
  if (targetBranchId !== user.branchId) {
    throw new BranchScopeError();
  }
}

/**
 * Filial-cheklangan foydalanuvchi uchun WHERE filtri sifatida
 * ishlatiladigan qiymat: global bo'lsa `null` (filtrsiz — hammasi),
 * aks holda o'zining branch_id'si.
 */
export function scopedBranchId(user: CurrentUser): string | null {
  return user.branchId;
}

/**
 * Tashkilot tuzilishi (filial/ombor/kassa yaratish-tahrirlash) — bu
 * FAQAT egasi/global admin ishi (`branch_id === null`). Filialga
 * biriktirilgan ("do'kon boshqaruvchisi") admin xodimlar/ombor
 * qoldig'ini to'liq boshqarsa ham, YANGI FILIAL/OMBOR/KASSA OCHISH —
 * markazlashgan qaror bo'lib qoladi (aks holda bir do'kon boshqaruvchisi
 * boshqa do'konning tuzilishini o'zgartirib qo'yishi mumkin edi).
 */
export async function requireGlobalAdmin(): Promise<CurrentUser> {
  const user = await requireRole(['admin']);
  if (user.branchId !== null) {
    throw new Error('Bu amal faqat asosiy (filialga biriktirilmagan) administratorga ruxsat etilgan');
  }
  return user;
}

/** Bosh administrator: filialga bog'lanmagan admin (bitta do'konli biznesda — o'sha admin) yoki Merko bosh admini. */
export async function requireOwner(): Promise<CurrentUser> {
  const user = await requireRole(['admin']);
  if (user.branchId !== null && !user.isSuperadmin) {
    throw new Error('Bu amalni faqat bosh administrator bajara oladi');
  }
  return user;
}
