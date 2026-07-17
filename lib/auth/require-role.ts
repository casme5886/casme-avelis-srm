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
