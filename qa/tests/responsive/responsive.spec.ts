import { STORAGE_STATE } from '../storage';
import { test, expect, type Page } from '@playwright/test';

// Sin desbordes horizontales de página en móvil, tablet y escritorio.
test.use({ storageState: STORAGE_STATE });

const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';
const ADMIN = { usuario: process.env.QA_ADMIN_USER || 'admin', password: process.env.QA_ADMIN_PASSWORD || '' };
const VIEWPORTS = [
  { name: 'movil', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'escritorio', width: 1280, height: 800 },
];

async function login(page: Page) {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  // En móvil el menú lateral empieza oculto: basta con ver el menú o su botón.
  await expect(
    page.getByRole('navigation', { name: 'Navegación principal' }).or(page.getByRole('button', { name: 'Abrir menú' })).first()
  ).toBeVisible({ timeout: 10000 });
}

async function abrirMenu(page: Page) {
  // En móvil y tablet el menú lateral empieza oculto: se abre con el botón de menú.
  const abrir = page.getByRole('button', { name: 'Abrir menú' });
  if (await abrir.isVisible().catch(() => false)) await abrir.click();
}

async function irAMantenedor(page: Page, nombre: string) {
  await abrirMenu(page);
  const grupo = page.getByRole('button', { name: /^Control de Asistencia\b/ }).first();
  await expect(grupo).toBeVisible({ timeout: 10000 });
  const item = page.getByRole('button', { name: nombre, exact: true });
  // Solo se abre el grupo si está cerrado (aria-expanded); no se alterna a ciegas.
  if ((await grupo.getAttribute('aria-expanded')) !== 'true') await grupo.click();
  await expect(item).toBeVisible({ timeout: 10000 });
  await item.click();
}

async function sinDesbordeHorizontal(page: Page) {
  const { scroll, ancho } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ancho: window.innerWidth,
  }));
  expect(scroll, 'la página no debe tener scroll horizontal').toBeLessThanOrEqual(ancho + 1);
}

for (const vp of VIEWPORTS) {
  test.describe(`responsive ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('Mantenedor de Ingresos sin desborde', async ({ page }) => {
      await login(page);
      await irAMantenedor(page, 'Mantenedor de Ingresos');
      await expect(page.getByRole('heading', { name: 'Mantenedor de Ingresos' }).first()).toBeVisible({ timeout: 10000 });
      await sinDesbordeHorizontal(page);
    });

    test('Mantenedor de Registros sin desborde', async ({ page }) => {
      await login(page);
      await irAMantenedor(page, 'Mantenedor de Registros');
      await expect(page.getByRole('heading', { name: 'Mantenedor de Registros' }).first()).toBeVisible({ timeout: 10000 });
      await sinDesbordeHorizontal(page);
    });
  });
}
