import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Casme/Avelis webhook route'laridagi HMAC-SHA256 imzo tekshiruvi —
 * aynan bir xil mantiq, endi ALOHIDA, SINALADIGAN modulga chiqarildi
 * (avval har ikkala `route.ts` faylida alohida-alohida yozilgan edi).
 *
 * ⚠️ BU — TOZA REFAKTOR: xatti-harakat 1 baytga ham o'zgarmagan,
 * faqat joylashuvi o'zgargan (DRY + test qamrovi uchun). `route.ts`
 * fayllari endi shu funksiyani import qilib ishlatadi.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signature: string | null,
  secret: string | undefined
): boolean {
  if (!signature) return false;
  if (!secret) {
    throw new Error('Webhook maxfiy kaliti (secret) sozlanmagan');
  }

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');

  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (sigBuffer.length !== expectedBuffer.length) return false;

  return timingSafeEqual(sigBuffer, expectedBuffer);
}
