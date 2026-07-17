import type { z } from 'zod';

/**
 * ✅ SENIOR REVIEW FIX: bu funksiya avval 10 ta `lib/actions/*.ts`
 * faylida so'zma-so'z nusxalangan edi. Endi yagona manba.
 *
 * Zod xatolarini foydalanuvchiga tushunarli, bitta qatorli xabarga
 * aylantiradi. Barcha Server Action'larda bir xil formatda ishlatiladi.
 */
export function formatZodError(error: z.ZodError): Error {
  return new Error(error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '));
}
