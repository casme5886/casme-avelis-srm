import { describe, it, expect } from 'vitest';
import {
  escapeHtml,
  formatMoney,
  newOrderTemplate,
  lowStockTemplate,
  cashShiftReportTemplate,
  debtReminderTemplate,
} from '@/lib/telegram/templates';

describe('escapeHtml — Telegram HTML-injection himoyasi', () => {
  it('<script> teglarini escape qiladi', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('& belgisini escape qiladi', () => {
    expect(escapeHtml('Jasur & Co')).toBe('Jasur &amp; Co');
  });

  it('null/undefined uchun bo\'sh satr qaytaradi', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('sonlarni satrga aylantiradi', () => {
    expect(escapeHtml(123)).toBe('123');
  });
});

describe('formatMoney', () => {
  it('sonni uz-UZ formatida + "so\'m" bilan qaytaradi', () => {
    // ⚠️ TOPILMA: `toLocaleString('uz-UZ')` minglik ajratkichi sifatida
    // ODDIY bo'shliq (U+0020) EMAS, uzilmaydigan bo'shliq (NBSP,
    // U+00A0) ishlatadi — Node'ning Intl implementatsiyasi shunday.
    // Test shu HAQIQIY belgini kutadi.
    expect(formatMoney(150000)).toBe('150\u00A0000 so\'m');
  });

  it('kasr qismini yaxlitlaydi', () => {
    expect(formatMoney(1000.7)).toBe('1\u00A0001 so\'m');
  });
});

describe('newOrderTemplate — HTML-injection real senariylar', () => {
  it('zararli mijoz nomini xavfsiz chiqaradi', () => {
    const result = newOrderTemplate({
      orderNumber: 'CASME-001',
      channel: 'casme',
      totalAmount: 100000,
      itemCount: 2,
      customerName: '<img src=x onerror=alert(1)>',
    });
    expect(result).not.toContain('<img');
    expect(result).toContain('&lt;img');
  });

  it('customerName bo\'lmaganda qatorni tashlab ketadi', () => {
    const result = newOrderTemplate({
      orderNumber: 'CASME-002',
      channel: 'avelis',
      totalAmount: 50000,
      itemCount: 1,
      customerName: null,
    });
    expect(result).not.toContain('Mijoz:');
  });

  it('order raqamini <code> teg ichiga oladi', () => {
    const result = newOrderTemplate({
      orderNumber: 'CASME-003',
      channel: 'casme',
      totalAmount: 1000,
      itemCount: 1,
      customerName: 'Test',
    });
    expect(result).toContain('<code>CASME-003</code>');
  });
});

describe('lowStockTemplate', () => {
  it('20 tadan ortiq elementda "va yana N ta" ko\'rsatadi', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({
      name: `Mahsulot ${i}`,
      sku: `SKU-${i}`,
      quantity: 1,
      minQuantity: 10,
    }));
    const result = lowStockTemplate(items);
    expect(result).toContain('va yana 5 ta mahsulot');
  });

  it('bo\'sh ro\'yxatda ham qulamaydi', () => {
    expect(() => lowStockTemplate([])).not.toThrow();
  });
});

describe('cashShiftReportTemplate', () => {
  it('musbat farqda "Ortiqcha" ko\'rsatadi', () => {
    const result = cashShiftReportTemplate({
      cashierName: 'Aziza',
      tillName: 'Kassa-1',
      openingCash: 100000,
      closingCash: 250000,
      expectedCash: 200000,
      difference: 50000,
    });
    expect(result).toContain('Ortiqcha');
  });

  it('manfiy farqda "Kamomad" ko\'rsatadi (absolyut qiymat bilan)', () => {
    const result = cashShiftReportTemplate({
      cashierName: 'Aziza',
      tillName: 'Kassa-1',
      openingCash: 100000,
      closingCash: 150000,
      expectedCash: 200000,
      difference: -50000,
    });
    expect(result).toContain('Kamomad');
    expect(result).not.toContain('-50');
  });

  it('nolga teng farqda "Farq yo\'q" ko\'rsatadi', () => {
    const result = cashShiftReportTemplate({
      cashierName: 'Aziza',
      tillName: 'Kassa-1',
      openingCash: 100000,
      closingCash: 200000,
      expectedCash: 200000,
      difference: 0,
    });
    expect(result).toContain('Farq yo\'q');
  });
});

describe('debtReminderTemplate', () => {
  it('jami qarz summasini to\'g\'ri hisoblaydi', () => {
    const result = debtReminderTemplate([
      { customerName: 'A', phone: '+998901111111', amount: 100000, daysOverdue: 5 },
      { customerName: 'B', phone: '+998902222222', amount: 200000, daysOverdue: 10 },
    ]);
    expect(result).toContain('300\u00A0000');
  });
});
