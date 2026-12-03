import 'server-only';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getTenantById, tenantAccess } from './server';

export const LIMITED_MESSAGE =
  "Obuna muddati tugagan — hisob qisman bloklangan. Sotuv va yangi ma'lumot qo'shish uchun obunani uzaytiring (Sozlamalar → Obuna).";

/**
 * Qisman bloklangan (muddati o'tgan, lekin imtiyozli davrdagi) biznesda
 * yozuvchi amallarni to'xtatadi. Ko'rish va hisobotlar ishlayveradi.
 */
export async function assertTenantWritable() {
  const u = await getCurrentUser();
  if (!u?.tenantId || u.isSuperadmin) return;
  const t = await getTenantById(u.tenantId);
  if (t && tenantAccess(t) !== 'ok') throw new Error(LIMITED_MESSAGE);
}
