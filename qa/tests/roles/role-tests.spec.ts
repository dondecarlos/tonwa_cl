import { STORAGE_STATE } from '../storage';
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';
const ADMIN = { usuario: process.env.QA_ADMIN_USER || 'admin', password: process.env.QA_ADMIN_PASSWORD || '' };

test.use({ storageState: STORAGE_STATE });

test.describe('Role-Based Access Control', () => {
  test('01 Admin can access dashboard', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('main')).toBeVisible({ timeout: 5000 });
  });

  test('02 Admin can view user management', async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible({ timeout: 10000 });
    // Navigate to users panel - check if the menu option exists
    await expect(page.getByRole('button', { name: /usuarios|user management/i })).toBeVisible({ timeout: 5000 });
  });
});