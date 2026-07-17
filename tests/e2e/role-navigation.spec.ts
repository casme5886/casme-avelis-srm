import { test, expect } from '@playwright/test';
import { loginAs } from './fixtures';

test.describe('Rol asosidagi navigatsiya', () => {
  test('admin — Sidebar\'da "Boshqaruv" guruhini (Xodimlar, Sozlamalar) ko\'radi', async ({ page }) => {
    await loginAs(page, 'admin');
    await expect(page.getByRole('link', { name: 'Xodimlar' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sozlamalar' })).toBeVisible();
  });

  test('menejer — "Boshqaruv" guruhini KO\'RMAYDI', async ({ page }) => {
    await loginAs(page, 'menejer');
    await expect(page.getByRole('link', { name: 'Xodimlar' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Sozlamalar' })).toHaveCount(0);
  });

  test('kassir — faqat cheklangan bo\'limlarni ko\'radi', async ({ page }) => {
    await loginAs(page, 'kassir');
    await expect(page.getByRole('link', { name: 'Kassa (POS)' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Hisobotlar', exact: true })).toHaveCount(0);
  });

  test('kassir — /employees\'ga to\'g\'ridan-to\'g\'ri URL orqali kirishga urinadi, rad etiladi', async ({ page }) => {
    await loginAs(page, 'kassir');
    await page.goto('/employees');

    // Aniq xatti-harakat loyihaga bog'liq (redirect yoki xato xabari) —
    // muhimi, xodimlar RO'YXATI ko'RINMASLIGI.
    await expect(page.getByRole('table')).toHaveCount(0);
  });

  test('menejer — /settings\'ga kirsa "faqat admin" xabarini ko\'radi', async ({ page }) => {
    await loginAs(page, 'menejer');
    await page.goto('/settings');
    await expect(page.getByText(/faqat admin/i)).toBeVisible();
  });
});
