import { test as setup, expect } from '@playwright/test';
import { STORAGE_STATE } from './storage';

// Un solo inicio de sesión por ejecución: el resto de las pruebas reutiliza esta sesión.
// Así no se activa el límite de intentos de login del servidor.
const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';
const ADMIN = { usuario: process.env.QA_ADMIN_USER || 'admin', password: process.env.QA_ADMIN_PASSWORD || '' };

setup('inicio de sesión admin', async ({ page }) => {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  await page.getByRole('button', { name: /acceder|login/i }).click();
  await expect(
    page.getByRole('navigation', { name: 'Navegación principal' }).or(page.getByRole('button', { name: 'Abrir menú' })).first()
  ).toBeVisible({ timeout: 10000 });
  await page.context().storageState({ path: STORAGE_STATE });
});
