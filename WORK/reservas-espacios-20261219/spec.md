# Spec — Ordenar y Corregir "Reservar Espacios"

- **Gate:** `/acceptance-orchestrator` (`ready` -> `executing`)
- **Fecha:** 2026-12-19
- **Repo:** `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl`
- **Target:** `dev` (local, sin commit/push/deploy sin autorización explícita)
- **Max rounds:** 2

## Scope Lock
- **Permitidos:**
  - `components/ReservasPanel.tsx`
  - `components/reservas/*`
  - `components/DashboardPage.tsx` (solo montaje `<ReservasPanel user={user} canEdit={canEditSection('reservas')} />`)
  - `app/api/reservas-espacios/route.ts` (solo autorización de escritura en `POST`)
  - `lib/espacios.ts` (solo regex con doble backslash en L177, L215, L264)
- **Protegidos:** resto del repositorio (`EspaciosPanel.tsx`, `ResponsablesPanel.tsx`, `CalendarioPanel.tsx`, `DashboardGeneralPanel.tsx`, `app/globals.css`, `app/layout.tsx`, `lib/schema.ts`, `migrations/*`, `lib/auth.ts`, `lib/permisos.ts`, `app/api/tickets/*`, `app/api/espacios/*`, `app/api/reservas-espacios/[id]/route.ts`).
- **Rollback:** `WORK/reservas-espacios-20261219/backup/` (`SHA256SUMS.txt`).

## Acceptance Criteria (aprobados por usuario)
- AC1: Tipografía y cabecera estándar (`text-lg`, `text-base`, `text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400`, `text-sm`, `focus:ring-emerald-600/20`, Geist Sans + `tabular-nums`, sin `text-[10px]` ni abuso de `font-mono`).
- AC2: Paleta estricta (`white/zinc/emerald/amber/red`), 0 colores prohibidos (sin `rose`), SVGs inline `16px`, 0 emojis crudos.
- AC3: Modularización limpia en `components/reservas/*`; flujo lógico del formulario; modales fuera del `<form>` con `×` y click-outside; limpieza de campos al alternar `interno`/`externo`; sin `return` silencioso.
- AC4: Contrato `obs_fin` corregido en UI (lee y envía `obs_fin`, alineado con `PATCH /api/reservas-espacios/[id]` y D1).
- AC5: Responsividad `375px`, `768px`, `1280px+` sin overflow horizontal en light y dark mode.
- AC6: `eslint` (0 errores en archivos tocados), `tsc --noEmit` sin nuevos errores en archivos tocados, `NODE_ENV=production npx vite build --mode production` exit `0`, y verificación real en navegador local (`0` console errors, `0` network errors `>=400`).
- AC7: Regex corregidas en `lib/espacios.ts` (L177, L215, L264) y prueba de `intervaloDentroDeProgramacion` / `POST /api/reservas-espacios` válida vs fuera de programación (`409`).
- AC8: `DashboardPage.tsx` pasa `canEdit={canEditSection('reservas')}` a `ReservasPanel`; `POST /api/reservas-espacios` valida permiso de escritura.
- AC9: Catálogo `tipo_uso` deduplicado y espacios `en_mantenimiento`/`fuera_de_servicio` señalizados/bloqueados en el selector.
