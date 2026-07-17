import { test, expect } from '@playwright/test';
import { loginAs } from './fixtures';

test.describe('Login', () => {
  test('noto\'g\'ri email/parol bilan xato ko\'rsatadi', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('notogri@test.uz');
    await page.getByLabel(/parol/i).fill('notogriparol');
    await page.getByRole('button', { name: /kirish/i }).click();

    await expect(page.getByText(/xato|noto'g'ri/i)).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveURL(/login/);
  });

  test('to\'g\'ri ma\'lumot bilan dashboard\'ga yo\'naltiradi', async ({ page }) => {
    await loginAs(page, 'admin');
    await expect(page).toHaveURL(/dashboard/);
    await expect(page.getByRole('heading', { name: /xush kelibsiz/i })).toBeVisible();
  });

  test('tizimga kirmasdan /dashboard ochishga urinish — /login\'ga qaytaradi', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/login/, { timeout: 10_000 });
  });

  test('chiqish — sessiyani tugatadi', async ({ page }) => {
    await loginAs(page, 'admin');

    await page.getByRole('button', { name: /admin/i }).click(); // UserMenu trigger
    await page.getByRole('menuitem', { name: /chiqish/i }).click();

    await expect(page).toHaveURL(/login/, { timeout: 10_000 });

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/login/);
  });
});
