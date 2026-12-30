import { test, expect } from '@playwright/test';

const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';
const ADMIN = { usuario: process.env.QA_ADMIN_USER || 'admin', password: process.env.QA_ADMIN_PASSWORD || '' };

test.describe('Authentication', () => {
  test('01 Landing loads', async ({ page }) => {
    const res = await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    expect(res?.status()).toBeLessThan(400);
  });

  test('02 Login form visible', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await expect(page.getByLabel(/usuario/i)).toBeVisible({ timeout: 5000 });
    await expect(page.getByLabel(/contraseña/i)).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('button', { name: /acceder|login/i })).toBeVisible({ timeout: 5000 });
  });

  test('03 Login successful with admin', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
    await page.getByLabel(/contraseña/i).fill(ADMIN.password);
    await page.getByRole('button', { name: /acceder|login/i }).click();
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByLabel(/usuario/i)).toHaveCount(0);
  });

  test('04 Invalid credentials → 401', async ({ page }) => {
    let status = 0;
    page.on('response', res => {
      if (res.url().includes('/api/auth/login')) status = res.status();
    });
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/usuario/i).fill('invalid');
    await page.getByLabel(/contraseña/i).fill('invalid');
    await page.getByRole('button', { name: /acceder|login/i }).click();
    await page.waitForTimeout(2000);
    expect(status).toBe(401);
  });

  test('05 Dashboard loads after login', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
    await page.getByLabel(/contraseña/i).fill(ADMIN.password);
    await page.getByRole('button', { name: /acceder|login/i }).click();
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('main')).toBeVisible({ timeout: 5000 });
  });
});