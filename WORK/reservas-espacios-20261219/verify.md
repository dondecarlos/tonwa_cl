# Verificación QA Independiente — Reservar Espacios

- **Fecha:** 2026-12-20
- **Workspace:** `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl`
- **Estado final:** **APROBADO CON RIESGOS** *(validaciones estáticas y build de producción en verde; no se realizó prueba manual/interactiva en navegador live ni pruebas HTTP en runtime durante esta verificación)*

---

## 1. Comandos ejecutados y resultados reales

| # | Validación / Comando | Exit Code | Resultado observado |
|---|---|---:|---|
| 1 | `npx eslint components/ReservasPanel.tsx components/reservas/ components/DashboardPage.tsx` | `0` | **0 errores**, **1 warning** en `components/DashboardPage.tsx:297:9` (`'canManageUsers' is assigned a value but never used` — `@typescript-eslint/no-unused-vars`). `ReservasPanel.tsx` y `components/reservas/*` sin errores ni warnings. |
| 2 | `npx tsc --noEmit` | `0` | `TypeScript: No errors found`. |
| 3 | `NODE_ENV=production npx vite build --mode production` | `0` | Build de producción (`vite v8.3.0` / `vinext`, 5 etapas RSC/SSR/client) completado exitosamente. |
| 4 | `grep -rnE "text-\[10px\]\|rose-" components/ReservasPanel.tsx components/reservas/` | `1` | **0 coincidencias** de clases `text-[10px]` o `rose-` en `components/ReservasPanel.tsx` y `components/reservas/`. |

---

## 2. Estado de los criterios verificados

### 1. Tipografía Geist Sans + `tabular-nums`
- **Estado:** **CUMPLE**
- **Evidencia:**
  - `app/layout.tsx` (L7–L32) carga `Geist` (`--font-geist-sans`) y `Geist_Mono` (`--font-geist-mono`) y aplica sus variables en `<html>`.
  - `app/globals.css` (L76–L88) define `--font-sans: var(--font-geist-sans)` y asigna `font-family: var(--font-sans), ...` a `html, body`.
  - En `components/ReservasPanel.tsx` (L818, L826, L834) y `components/reservas/` (`ReservaFormCard.tsx`, `ReservasTable.tsx`, `ReservaModals.tsx`) se aplica `tabular-nums` en contadores KPI, inputs/selects de fecha y horario, badges horarios, cantidades de insumos, capacidades y celdas de tabla.
  - `grep` confirmó ausencia total de `text-[10px]` y `rose-`. (`font-mono` aparece únicamente en `components/reservas/ReservasTable.tsx` L245 y L359 para formateo de RUT).

### 2. Modularización en `components/reservas/*`
- **Estado:** **CUMPLE**
- **Evidencia:** `components/ReservasPanel.tsx` orquesta el estado y consume 4 módulos dedicados bajo `components/reservas/`:
  - `components/reservas/reservas-types.ts` (269 líneas): interfaces, constantes de diseño/bloques horarios y utilidades (`dedupeTiposUso`, `rangosProgramados`, `normalizeEstadoOperativo`, `estadoReservaBadgeClass`).
  - `components/reservas/ReservaFormCard.tsx` (672 líneas): formulario de nueva reserva con selector de espacios (espacios no operativos deshabilitados y señalizados), rango horario, tipo de uso con búsqueda y toggle `interno`/`externo`.
  - `components/reservas/ReservasTable.tsx` (413 líneas): vista responsive (cards en móvil `< lg` y tabla ordenable en `lg+`), filtro de canceladas, badges de llaves y acciones condicionadas a `canManage`.
  - `components/reservas/ReservaModals.tsx` (612 líneas): `ReservaInsumosModal`, `TipoUsoModal` y `ReservaLlavesModal` renderizados fuera del `<form>` principal en `ReservasPanel.tsx` (L938–L1000) y alineados con `obs_fin`.

### 3. `canEdit` en `components/DashboardPage.tsx`
- **Estado:** **CUMPLE**
- **Evidencia:**
  - `components/DashboardPage.tsx` (L292–L295) define `canEditSection` evaluando `Boolean(permisos[section]?.puede_ver && permisos[section]?.puede_editar)`.
  - En `components/DashboardPage.tsx` (L1021) monta `<ReservasPanel user={user} canEdit={canEditSection('reservas')} />`.
  - `components/ReservasPanel.tsx` (L50) calcula `canManage = canEdit ?? (user.rol === 'administrador' || user.rol === 'digitador')`; cuando `!canManage`, oculta `ReservaFormCard` mostrando el banner de modo consulta (L860–L935) y desactiva las acciones de edición en `ReservasTable` (L941).

### 4. Autorización `POST /api/reservas-espacios`
- **Estado:** **CUMPLE (con observación)**
- **Evidencia:**
  - En `app/api/reservas-espacios/route.ts` (L189–L199), `POST` verifica sesión mediante `getSessionUserFromRequest(req)` (`401` si no hay sesión) y restringe escritura a `administrador` o `digitador` (`403` para otros roles).
  - **Observación:** La validación en `POST` (al igual que `PUT`, `DELETE` y `PATCH` en `app/api/reservas-espacios/[id]/route.ts`) controla acceso por rol fijo (`administrador` | `digitador`) y no consulta dinámicamente la tabla `roles_permisos` (`puede_editar`). Si se personalizan permisos por rol en `roles_permisos`, UI y API podrían divergir.

### 5. Regex en `lib/espacios.ts`
- **Estado:** **CUMPLE**
- **Evidencia:** Verificadas en `lib/espacios.ts` las expresiones regulares en literales JS válidas (sin doble escape erróneo):
  - L177: `nombre.normalize('NFC').trim().replace(/\s+/g, ' ')`
  - L214 (ref. L215 del spec): `!/^\d{4}-\d{2}-\d{2}$/.test(fecha)`
  - L264: `!/^([01]\d|2[0-3]):(00|30)$/.test(inicio) || !/^([01]\d|2[0-3]):(00|30)$/.test(fin)`
  - También revisadas L522 (`HORA_HHMM_REGEX`), L523 (`FECHA_YYYYMMDD_REGEX`) y L734 (`horaRegex`): todas sintácticamente válidas.

---

## 3. Riesgos y pendientes para cierre total

1. **Sin prueba manual/live en navegador:** No se verificó en navegador real la renderización en light/dark mode, viewports `375px` / `768px` / `1280px+`, errores de consola o respuestas de red `>= 400`.
2. **Sin prueba funcional HTTP en runtime:** No se ejecutaron pruebas end-to-end contra `POST /api/reservas-espacios` (p. ej. rol sin permisos `403`, reserva válida `201` y fuera de programación `409`) ni contra `PATCH /api/reservas-espacios/[id]` con `obs_fin`.
3. **Warning preexistente de ESLint:** `canManageUsers` sin uso en `components/DashboardPage.tsx:297` (no bloqueante, exit `0`).
