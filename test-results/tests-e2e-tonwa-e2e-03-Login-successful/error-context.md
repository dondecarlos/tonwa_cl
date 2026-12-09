# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests/e2e/tonwa-e2e.spec.ts >> 03 Login successful
- Location: tests/e2e/tonwa-e2e.spec.ts:21:1

# Error details

```
TimeoutError: page.waitForURL: Timeout 10000ms exceeded.
=========================== logs ===========================
waiting for navigation to "http://localhost:3000/app" until "load"
============================================================
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - main [ref=e2]:
    - generic [ref=e3]:
      - complementary [ref=e4]:
        - generic [ref=e5]:
          - generic [ref=e10]:
            - generic [ref=e11]: Tonwa Gym
            - generic [ref=e12]: Sala de Máquinas
          - generic [ref=e13]:
            - generic [ref=e14]: Administrador
            - generic [ref=e15]: "@admin"
            - generic [ref=e16]: Administrador
          - navigation "Navegación principal" [ref=e17]:
            - generic [ref=e18]: Operación
            - button "Control de Asistencia" [ref=e19] [cursor=pointer]
            - button "Cupos en curso" [ref=e25] [cursor=pointer]
            - button "Reservas (Vóleibol / Salas)" [ref=e29] [cursor=pointer]
            - button "Calendario y Salas" [ref=e34] [cursor=pointer]
            - button "Resumen General (KPIs)" [ref=e38] [cursor=pointer]
            - button "Reportes y Trazabilidad" [ref=e45] [cursor=pointer]
            - button "Usuarios y Perfiles" [ref=e50] [cursor=pointer]
            - button "Parámetros" [ref=e57] [cursor=pointer]
          - generic [ref=e62]:
            - button "Cambiar a modo oscuro" [ref=e63]: 🌙
            - button "Salir" [ref=e64] [cursor=pointer]
      - generic [ref=e69]:
        - generic [ref=e71]:
          - generic [ref=e73]:
            - generic [ref=e74]:
              - heading "Control de Asistencia" [level=1] [ref=e75]
              - generic [ref=e76]: Miércoles, 9 de diciembre de 2026
            - paragraph [ref=e80]:
              - generic [ref=e81]: Turno 07:00–08:00
              - generic [ref=e82]: ·
              - generic [ref=e83]: Cupos 1/25
          - button "Ingreso Rápido F2" [ref=e84] [cursor=pointer]:
            - generic [ref=e87]: Ingreso Rápido
            - generic [ref=e88]: F2
        - main [ref=e89]:
          - generic [ref=e90]:
            - generic [ref=e91]:
              - generic [ref=e92]: Presentes
              - generic [ref=e99]:
                - generic [ref=e100]: "1"
                - generic [ref=e101]: / 25 cupos (4%)
            - generic [ref=e104]:
              - generic [ref=e105]:
                - generic [ref=e106]: Cupos Libres
                - generic [ref=e107]: Disponible
              - generic [ref=e109]: "24"
              - generic [ref=e110]: Disponibles en este turno
            - generic [ref=e111]:
              - generic [ref=e112]: Turno Actual
              - generic [ref=e117]:
                - generic [ref=e118]:
                  - generic [ref=e119]: 07:00
                  - generic [ref=e120]: hasta 08:00 · 60 min
                - combobox "Seleccionar turno" [ref=e121] [cursor=pointer]:
                  - option "07:00 - 08:00" [selected]
                  - option "08:00 - 09:00"
                  - option "09:00 - 10:00"
                  - option "10:00 - 11:00"
                  - option "14:00 - 15:00"
                  - option "15:00 - 16:00"
          - status [ref=e122]:
            - generic [ref=e123]: Turno de 60 min activo · Próximo cambio automático a las 08:00.
            - generic [ref=e126]: "Restante: 25:43"
          - generic [ref=e127]:
            - generic [ref=e129]:
              - generic [ref=e130]:
                - heading "Alumnos en Turno 07:00" [level=2] [ref=e131]
                - generic [ref=e132]: Miércoles, 9 de diciembre de 2026
              - paragraph [ref=e136]: 3 registros · 1 presentes · Actualización automática cada 5s
            - table [ref=e138]:
              - rowgroup [ref=e139]:
                - row [ref=e140]:
                  - columnheader "RUT" [ref=e141]:
                    - button "RUT" [ref=e142] [cursor=pointer]
                  - columnheader "Nombre" [ref=e144]:
                    - button "Nombre" [ref=e145] [cursor=pointer]
                  - columnheader "Edad" [ref=e147]:
                    - button "Edad" [ref=e148] [cursor=pointer]
                  - columnheader "Entrada ↓" [ref=e150]:
                    - button "Entrada ↓" [ref=e151] [cursor=pointer]:
                      - generic [ref=e152]: Entrada
                      - generic [ref=e153]: ↓
                  - columnheader "Salida" [ref=e154]:
                    - button "Salida" [ref=e155] [cursor=pointer]
                  - columnheader "Estado" [ref=e157]:
                    - button "Estado" [ref=e158] [cursor=pointer]
                  - columnheader "Acciones" [ref=e160]
              - rowgroup [ref=e161]:
                - row [ref=e162]:
                  - cell "11111111-1" [ref=e163]
                  - cell "María García" [ref=e164]
                  - cell "22 años" [ref=e166]
                  - cell "22:48" [ref=e167]
                  - cell "—" [ref=e168]
                  - cell "presente" [ref=e169]
                  - cell [ref=e172]:
                    - button "Editar" [ref=e173] [cursor=pointer]
                    - button "Eliminar" [ref=e178] [cursor=pointer]
                - row [ref=e182]:
                  - cell "12345678-5" [ref=e183]
                  - cell "Juan Pérez" [ref=e184]
                  - cell "20 años" [ref=e186]
                  - cell "22:48" [ref=e187]
                  - cell "—" [ref=e188]
                  - cell "retirado" [ref=e189]
                  - cell [ref=e192]:
                    - button "Editar" [ref=e193] [cursor=pointer]
                    - button "Eliminar" [ref=e198] [cursor=pointer]
                - row [ref=e202]:
                  - cell "22222222-2" [ref=e203]
                  - cell "Carlos López" [ref=e204]
                  - cell "19 años" [ref=e206]
                  - cell "22:48" [ref=e207]
                  - cell "—" [ref=e208]
                  - cell "ausente" [ref=e209]
                  - cell [ref=e212]:
                    - button "Editar" [ref=e213] [cursor=pointer]
                    - button "Eliminar" [ref=e218] [cursor=pointer]
  - generic [ref=e224]:
    - generic [ref=e225]: Drag to move the badge to another corner. To move it with a keyboard, open Preferences and choose Position.
    - button "Open Next.js Dev Tools" [ref=e228]
  - alert [ref=e232]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.setTimeout(60000);
  4  | 
  5  | const BASE_URL = 'http://localhost:3000';
  6  | const ADMIN = { usuario: 'admin', password: 'TonwaGym!2026#Safe94' };
  7  | 
  8  | test('01 Landing loads', async ({ page }) => {
  9  |   const res = await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  10 |   expect(res?.status()).toBeLessThan(400);
  11 | });
  12 | 
  13 | test('02 Login form visible', async ({ page }) => {
  14 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  15 |   
  16 |   await expect(page.getByLabel(/usuario/i)).toBeVisible({ timeout: 5000 });
  17 |   await expect(page.getByLabel(/contraseña/i)).toBeVisible({ timeout: 5000 });
  18 |   await expect(page.getByRole('button', { name: /acceder|login/i })).toBeVisible({ timeout: 5000 });
  19 | });
  20 | 
  21 | test('03 Login successful', async ({ page }) => {
  22 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  23 |   
  24 |   await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  25 |   await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  26 |   await page.getByRole('button', { name: /acceder|login/i }).click();
  27 |   
> 28 |   await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
     |              ^ TimeoutError: page.waitForURL: Timeout 10000ms exceeded.
  29 |   expect(page.url()).toContain('/app');
  30 | });
  31 | 
  32 | test('04 Dashboard loads', async ({ page }) => {
  33 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  34 |   
  35 |   await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  36 |   await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  37 |   await page.getByRole('button', { name: /acceder|login/i }).click();
  38 |   
  39 |   await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
  40 |   await expect(page.locator('main')).toBeVisible({ timeout: 5000 });
  41 | });
  42 | 
  43 | test('05 Responsive Desktop', async ({ page }) => {
  44 |   await page.setViewportSize({ width: 1280, height: 800 });
  45 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  46 |   
  47 |   const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  48 |   const viewport = await page.evaluate(() => window.innerWidth);
  49 |   expect(scrollWidth).toBeLessThanOrEqual(viewport);
  50 | });
  51 | 
  52 | test('06 Responsive Mobile', async ({ page }) => {
  53 |   await page.setViewportSize({ width: 390, height: 844 });
  54 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  55 |   
  56 |   const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  57 |   const viewport = await page.evaluate(() => window.innerWidth);
  58 |   expect(scrollWidth).toBeLessThanOrEqual(viewport);
  59 | });
  60 | 
  61 | test('07 Invalid credentials → 401', async ({ page }) => {
  62 |   let status = 0;
  63 |   page.on('response', res => {
  64 |     if (res.url().includes('/api/auth/login')) status = res.status();
  65 |   });
  66 |   
  67 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  68 |   await page.getByLabel(/usuario/i).fill('invalid');
  69 |   await page.getByLabel(/contraseña/i).fill('invalid');
  70 |   await page.getByRole('button', { name: /acceder|login/i }).click();
  71 |   
  72 |   await page.waitForTimeout(2000);
  73 |   expect(status).toBe(401);
  74 | });
  75 | 
  76 | test('08 No HTTP 5xx', async ({ page }) => {
  77 |   const errors: number[] = [];
  78 |   page.on('response', res => {
  79 |     if (res.status() >= 500) errors.push(res.status());
  80 |   });
  81 |   
  82 |   await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  83 |   await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  84 |   await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  85 |   await page.getByRole('button', { name: /acceder|login/i }).click();
  86 |   
  87 |   try {
  88 |     await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
  89 |   } catch (e) {
  90 |     // ignore timeout
  91 |   }
  92 |   
  93 |   await page.waitForTimeout(1000);
  94 |   expect(errors).toHaveLength(0);
  95 | });
  96 | 
```