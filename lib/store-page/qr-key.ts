import 'server-only';
import { createHmac } from 'crypto';

/**
 * Chekdagi QR uchun maxfiy kalit: do'kon sahifasi o'chirilgan bo'lsa ham
 * faqat chekdagi QR (va Merko katalogi) orqali ochiladi, oddiy havola esa ishlamaydi.
 */
export function storeQrKey(slug: string) {
  const secret = (process.env.SUPERADMIN_2FA_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'merko') + ':store-qr';
  return createHmac('sha256', secret).update(slug.toLowerCase()).digest('base64url').slice(0, 10);
}
