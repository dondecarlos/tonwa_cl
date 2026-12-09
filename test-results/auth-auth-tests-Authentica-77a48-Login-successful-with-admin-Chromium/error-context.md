# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth/auth-tests.spec.ts >> Authentication >> 03 Login successful with admin
- Location: qa/tests/auth/auth-tests.spec.ts:19:3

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
            - button "Monitoreo Diario" [ref=e25] [cursor=pointer]
            - button "Cupos en curso" [ref=e29] [cursor=pointer]
            - button "Reservas (Vóleibol / Salas)" [ref=e33] [cursor=pointer]
            - button "Calendario y Salas" [ref=e38] [cursor=pointer]
            - button "Turnos Laborales" [ref=e42] [cursor=pointer]
            - button "Bitácora e Incidentes" [ref=e47] [cursor=pointer]
            - button "Resumen General (KPIs)" [ref=e52] [cursor=pointer]
            - button "Reportes y Trazabilidad" [ref=e59] [cursor=pointer]
            - button "Usuarios y Perfiles" [ref=e64] [cursor=pointer]
            - button "Parámetros" [ref=e71] [cursor=pointer]
          - generic [ref=e76]:
            - button "Cambiar a modo oscuro" [ref=e77]: 🌙
            - button "Salir" [ref=e78] [cursor=pointer]
      - generic [ref=e83]:
        - generic [ref=e85]:
          - generic [ref=e87]:
            - generic [ref=e88]:
              - heading "Control de Asistencia" [level=1] [ref=e89]
              - generic [ref=e90]: Miércoles, 9 de diciembre de 2026
            - paragraph [ref=e94]:
              - generic [ref=e95]: Turno 09:00–10:00
              - generic [ref=e96]: ·
              - generic [ref=e97]: Cupos 0/25
          - button "Ingreso Rápido F2" [ref=e98] [cursor=pointer]:
            - generic [ref=e101]: Ingreso Rápido
            - generic [ref=e102]: F2
        - main [ref=e103]:
          - generic [ref=e104]:
            - generic [ref=e105]:
              - generic [ref=e106]: Presentes
              - generic [ref=e113]:
                - generic [ref=e114]: "0"
                - generic [ref=e115]: / 25 cupos (0%)
            - generic [ref=e117]:
              - generic [ref=e118]:
                - generic [ref=e119]: Cupos Libres
                - generic [ref=e120]: Disponible
              - generic [ref=e122]: "25"
              - generic [ref=e123]: Disponibles en este turno
            - generic [ref=e124]:
              - generic [ref=e125]: Turno Actual
              - generic [ref=e130]:
                - generic [ref=e131]:
                  - generic [ref=e132]: 09:00
                  - generic [ref=e133]: hasta 10:00 · 60 min
                - combobox "Seleccionar turno" [ref=e134] [cursor=pointer]:
                  - option "07:00 - 08:00" [selected]
                  - option "08:00 - 09:00"
                  - option "09:00 - 10:00"
                  - option "10:00 - 11:00"
                  - option "14:00 - 15:00"
                  - option "15:00 - 16:00"
          - status [ref=e135]:
            - generic [ref=e136]: Turno de 60 min activo · Próximo cambio automático a las 10:00.
            - generic [ref=e139]: "Restante: 15:30"
          - generic [ref=e140]:
            - generic [ref=e142]:
              - generic [ref=e143]:
                - heading "Alumnos en Turno 09:00" [level=2] [ref=e144]
                - generic [ref=e145]: Miércoles, 9 de diciembre de 2026
              - paragraph [ref=e149]: 0 registros · 0 presentes · Actualización automática cada 5s
            - table [ref=e151]:
              - rowgroup [ref=e152]:
                - row [ref=e153]:
                  - columnheader "RUT" [ref=e154]:
                    - button "RUT" [ref=e155] [cursor=pointer]
                  - columnheader "Nombre" [ref=e157]:
                    - button "Nombre" [ref=e158] [cursor=pointer]
                  - columnheader "Edad" [ref=e160]:
                    - button "Edad" [ref=e161] [cursor=pointer]
                  - columnheader "Entrada ↓" [ref=e163]:
                    - button "Entrada ↓" [ref=e164] [cursor=pointer]:
                      - generic [ref=e165]: Entrada
                      - generic [ref=e166]: ↓
                  - columnheader "Salida" [ref=e167]:
                    - button "Salida" [ref=e168] [cursor=pointer]
                  - columnheader "Estado" [ref=e170]:
                    - button "Estado" [ref=e171] [cursor=pointer]
                  - columnheader "Acciones" [ref=e173]
              - rowgroup [ref=e174]:
                - row [ref=e175]:
                  - cell "No hay alumnos registrados en este turno." [ref=e176]
  - generic [ref=e179]:
    - generic [ref=e180]: Drag to move the badge to another corner. To move it with a keyboard, open Preferences and choose Position.
    - button "Open Next.js Dev Tools" [ref=e183]
  - alert [ref=e187]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | const BASE_URL = 'http://localhost:3000';
  4  | const ADMIN = { usuario: 'admin', password: 'TonwaGym!2026#Safe94' };
  5  | 
  6  | test.describe('Authentication', () => {
  7  |   test('01 Landing loads', async ({ page }) => {
  8  |     const res = await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  9  |     expect(res?.status()).toBeLessThan(400);
  10 |   });
  11 | 
  12 |   test('02 Login form visible', async ({ page }) => {
  13 |     await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  14 |     await expect(page.getByLabel(/usuario/i)).toBeVisible({ timeout: 5000 });
  15 |     await expect(page.getByLabel(/contraseña/i)).toBeVisible({ timeout: 5000 });
  16 |     await expect(page.getByRole('button', { name: /acceder|login/i })).toBeVisible({ timeout: 5000 });
  17 |   });
  18 | 
  19 |   test('03 Login successful with admin', async ({ page }) => {
  20 |     await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  21 |     await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  22 |     await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  23 |     await page.getByRole('button', { name: /acceder|login/i }).click();
> 24 |     await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
     |                ^ TimeoutError: page.waitForURL: Timeout 10000ms exceeded.
  25 |     expect(page.url()).toContain('/app');
  26 |   });
  27 | 
  28 |   test('04 Invalid credentials → 401', async ({ page }) => {
  29 |     let status = 0;
  30 |     page.on('response', res => {
  31 |       if (res.url().includes('/api/auth/login')) status = res.status();
  32 |     });
  33 |     await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  34 |     await page.getByLabel(/usuario/i).fill('invalid');
  35 |     await page.getByLabel(/contraseña/i).fill('invalid');
  36 |     await page.getByRole('button', { name: /acceder|login/i }).click();
  37 |     await page.waitForTimeout(2000);
  38 |     expect(status).toBe(401);
  39 |   });
  40 | 
  41 |   test('05 Dashboard loads after login', async ({ page }) => {
  42 |     await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  43 |     await page.getByLabel(/usuario/i).fill(ADMIN.usuario);
  44 |     await page.getByLabel(/contraseña/i).fill(ADMIN.password);
  45 |     await page.getByRole('button', { name: /acceder|login/i }).click();
  46 |     await page.waitForURL(`${BASE_URL}/app`, { timeout: 10000 });
  47 |     await expect(page.locator('main')).toBeVisible({ timeout: 5000 });
  48 |   });
  49 | });
```