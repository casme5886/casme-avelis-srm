import { describe, it, expect } from 'vitest';
import { cn, sanitizeSearchTerm } from '@/lib/utils';

describe('sanitizeSearchTerm — PostgREST filter-injection himoyasi', () => {
  it('oddiy matnni o\'zgartirmasdan qaytaradi', () => {
    expect(sanitizeSearchTerm('Vitamin C Serum')).toBe('Vitamin C Serum');
  });

  it('vergul belgisini olib tashlaydi (filter ajratkichi)', () => {
    expect(sanitizeSearchTerm('test,injected')).toBe('testinjected');
  });

  it('qavslarni olib tashlaydi (PostgREST or() sintaksisi)', () => {
    expect(sanitizeSearchTerm('a(b)c')).toBe('abc');
  });

  it('nuqta va yulduzchani olib tashlaydi', () => {
    expect(sanitizeSearchTerm('a.b*c')).toBe('abc');
  });

  it('haqiqiy hujum vektorini zararsizlantiradi', () => {
    // Bu — filter-in\'ektsiya SINOVI: agar sanitizatsiya ishlamasa,
    // bu qator PostgREST'da qo'shimcha "or" shartini qo'shган bo'lardi.
    const malicious = 'x%,is_active.eq.false,or(role.eq.admin';
    const result = sanitizeSearchTerm(malicious);
    expect(result).not.toContain(',');
    expect(result).not.toContain('(');
    expect(result).not.toContain(')');
  });

  it('o\'zbekcha apostrofni SAQLAYDI (imlo belgisi, xavfli emas)', () => {
    expect(sanitizeSearchTerm('bo\'lishi')).toBe('bo\'lishi');
  });

  it('bosh/oxiridagi bo\'shliqlarni olib tashlaydi', () => {
    expect(sanitizeSearchTerm('  serum  ')).toBe('serum');
  });

  it('bo\'sh satr uchun bo\'sh satr qaytaradi', () => {
    expect(sanitizeSearchTerm('')).toBe('');
  });
});

describe('cn — Tailwind klass birlashtirish', () => {
  it('bir nechta klassni birlashtiradi', () => {
    expect(cn('px-2', 'py-4')).toBe('px-2 py-4');
  });

  it('ziddiyatli Tailwind klasslarida oxirgisi g\'olib chiqadi', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
  });

  it('shartli (falsy) qiymatlarni e\'tiborsiz qoldiradi', () => {
    expect(cn('base', false && 'hidden', undefined, null)).toBe('base');
  });
});
