import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { formatZodError } from '@/lib/utils/zod-error';

describe('formatZodError', () => {
  it('bitta xatoni "path: message" formatida qaytaradi', () => {
    const schema = z.object({ name: z.string().min(3) });
    const result = schema.safeParse({ name: 'ab' });

    expect(result.success).toBe(false);
    if (!result.success) {
      const err = formatZodError(result.error);
      expect(err.message).toContain('name:');
      expect(err).toBeInstanceOf(Error);
    }
  });

  it('bir nechta xatoni "; " bilan birlashtiradi', () => {
    const schema = z.object({ name: z.string().min(3), age: z.number().positive() });
    const result = schema.safeParse({ name: 'a', age: -5 });

    expect(result.success).toBe(false);
    if (!result.success) {
      const err = formatZodError(result.error);
      expect(err.message).toContain(';');
      expect(err.message).toContain('name:');
      expect(err.message).toContain('age:');
    }
  });

  it('ichma-ich (nested) maydon yo\'lini nuqta bilan ko\'rsatadi', () => {
    const schema = z.object({ customer: z.object({ phone: z.string().min(9) }) });
    const result = schema.safeParse({ customer: { phone: '1' } });

    expect(result.success).toBe(false);
    if (!result.success) {
      const err = formatZodError(result.error);
      expect(err.message).toContain('customer.phone:');
    }
  });
});
