import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';
const ADMIN = { usuario: process.env.QA_ADMIN_USER || 'admin', password: process.env.QA_ADMIN_PASSWORD || '' };

test.describe('Reservation System', () => {
  test('01 Admin can create a reservation', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
    await page.getByLabel(/contraseña/i).fill(ADMIN.password);
    await page.getByRole('button', { name: /acceder|login/i }).click();
    await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
    
    // Navigate to reservations
    await page.getByRole('button', { name: /reservas|reservations/i }).click();
    await page.waitForLoadState('networkidle');
    
    // Try to create a reservation
    await page.getByRole('button', { name: /reservar|book/i }).click();
    await page.waitForLoadState('networkidle');
    
    // Fill in reservation form
    await page.selectOption('select', { label: 'Vóleibol' });
    await page.fill('input[type="date"]', '2026-12-20');
    await page.fill('input[name="hora_inicio"]', '08:00');
    await page.fill('input[name="hora_fin"]', '09:00');
    await page.fill('input[name="solicitante"]', 'Test User');
    await page.click('button:has-text("Reservar")');

    // Should succeed
    await expect(page.locator('[class*="success"]')).toBeVisible({ timeout: 3000 });
  });

  test('02 Overlap reservation rejected', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
    await page.getByLabel(/contraseña/i).fill(ADMIN.password);
    await page.getByRole('button', { name: /acceder|login/i }).click();
    await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });

    await page.getByRole('button', { name: /reservas|reservations/i }).click();
    await page.waitForLoadState('networkidle');

    // Try to create overlapping reservation (same time)
    await page.selectOption('select', { label: 'Vóleibol' });
    await page.fill('input[type="date"]', '2026-12-20');
    await page.fill('input[name="hora_inicio"]', '08:00');
    await page.fill('input[name="hora_fin"]', '09:00');
    await page.fill('input[name="solicitante"]', 'Test User 2');
    await page.click('button:has-text("Reservar")');

    // Should show conflict error
    await expect(page.locator('text=/conflicto|conflict|ya está reservado/i')).toBeVisible({ timeout: 3000 });
  });
});