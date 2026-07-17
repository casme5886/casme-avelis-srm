import { describe, it, expect } from 'vitest';
import { createHmac } from 'crypto';
import { verifyWebhookSignature } from '@/lib/webhooks/signature';

function sign(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

describe('verifyWebhookSignature — Casme/Avelis HMAC tekshiruvi', () => {
  const secret = 'test-secret-key';
  const body = JSON.stringify({ order_id: 'ORD-1', items: [] });

  it('to\'g\'ri imzoni qabul qiladi', () => {
    const validSig = sign(body, secret);
    expect(verifyWebhookSignature(body, validSig, secret)).toBe(true);
  });

  it('noto\'g\'ri imzoni rad etadi', () => {
    expect(verifyWebhookSignature(body, 'butunlay-notogri-imzo', secret)).toBe(false);
  });

  it('imzo yo\'q (null) bo\'lsa rad etadi', () => {
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
  });

  it('body o\'zgargan bo\'lsa (tamper) rad etadi', () => {
    const validSig = sign(body, secret);
    const tamperedBody = JSON.stringify({ order_id: 'ORD-2', items: [] });
    expect(verifyWebhookSignature(tamperedBody, validSig, secret)).toBe(false);
  });

  it('boshqa maxfiy kalit bilan imzolangan bo\'lsa rad etadi', () => {
    const sigWithWrongSecret = sign(body, 'boshqa-kalit');
    expect(verifyWebhookSignature(body, sigWithWrongSecret, secret)).toBe(false);
  });

  it('secret sozlanmagan bo\'lsa (undefined) aniq xato tashlaydi', () => {
    expect(() => verifyWebhookSignature(body, 'har-qanday-imzo', undefined)).toThrow(
      'Webhook maxfiy kaliti'
    );
  });

  it('turli uzunlikdagi imzolarni xavfsiz (timingSafeEqual) rad etadi', () => {
    // timingSafeEqual uzunlik mos kelmasa xato tashlaydi — funksiya
    // buni oldindan tekshirib, false qaytarishi kerak (qulamasligi kerak)
    expect(() => verifyWebhookSignature(body, 'qisqa', secret)).not.toThrow();
    expect(verifyWebhookSignature(body, 'qisqa', secret)).toBe(false);
  });
});
