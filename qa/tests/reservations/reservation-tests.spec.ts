import { STORAGE_STATE } from '../storage';
import { test, expect } from '@playwright/test';

// Pruebas de solo lectura: no crean reservas reales en producción.
const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';
const ADMIN = { usuario: process.env.QA_ADMIN_USER || 'admin', password: process.env.QA_ADMIN_PASSWORD || '' };

async function login(page: import('@playwright/test').Page) {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible({ timeout: 10000 });
}

test.use({ storageState: STORAGE_STATE });

test.describe('Reservation System', () => {
  test('01 Admin opens the reservation form', async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: /Espacios y Reservas/ }).click();
    await page.getByRole('button', { name: 'Reservar Espacios' }).click();
    await expect(page.getByRole('heading', { name: 'Reservar Espacios', exact: true }).first()).toBeVisible({ timeout: 10000 });
  });

  test('02 Admin opens the spaces list without server errors', async ({ page }) => {
    const errores: number[] = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 500) errores.push(res.status());
    });
    await login(page);
    await page.getByRole('button', { name: /Espacios y Reservas/ }).click();
    await page.getByRole('button', { name: 'Listado de Espacios' }).click();
    await page.waitForLoadState('networkidle');
    expect(errores).toEqual([]);
  });
});
