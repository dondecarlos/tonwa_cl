import { test, expect } from '@playwright/test';

test.setTimeout(60000);

const BASE_URL = 'http://localhost:3000';
const ADMIN = { usuario: 'admin', password: 'TonwaGym!2026#Safe94' };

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

test('03 Login successful', async ({ page }) => {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  
  await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  await page.getByRole('button', { name: /acceder|login/i }).click();
  
  await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
  expect(page.url()).toContain('/app');
});

test('04 Dashboard loads', async ({ page }) => {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  
  await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  await page.getByRole('button', { name: /acceder|login/i }).click();
  
  await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
  await expect(page.locator('main')).toBeVisible({ timeout: 5000 });
});

test('05 Responsive Desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewport = await page.evaluate(() => window.innerWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewport);
});

test('06 Responsive Mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewport = await page.evaluate(() => window.innerWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewport);
});

test('07 Invalid credentials → 401', async ({ page }) => {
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

test('08 No HTTP 5xx', async ({ page }) => {
  const errors: number[] = [];
  page.on('response', res => {
    if (res.status() >= 500) errors.push(res.status());
  });
  
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  await page.getByRole('button', { name: /acceder|login/i }).click();
  
  try {
    await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
  } catch (e) {
    // ignore timeout
  }
  
  await page.waitForTimeout(1000);
  expect(errors).toHaveLength(0);
});
