---
trigger: always_on
description: Paleta visual obligatoria de Tonwa Gym.
---
# Regla Obligatoria: Paleta Visual Estricta (Tonwa Gym)

**Aplica a todo componente, página, modal, badge y tabla en `tonwa_cl/`.**

1. **Colores PERMITIDOS únicamente:**
   - **Neutros / Superficies / Bordes / Texto:** `white`, `zinc-50` a `zinc-950` (siempre con soporte modo claro + oscuro: `bg-white dark:bg-zinc-900`, `border-zinc-200 dark:border-zinc-800`, `text-zinc-900 dark:text-zinc-100`).
   - **Primario / Positivo / Aprobado:** `emerald-*` (`emerald-600` botones principales, `emerald-50`/`emerald-950` fondos suaves).
   - **Alerta / Pendiente / Observado:** `amber-*`.
   - **Error / Peligro / Rechazado:** `red-*`.
2. **Colores PROHIBIDOS (NO agregar nuevos):**
   - `slate`, `sky`, `indigo`, `teal`, `rose`, `violet`, `purple`, `pink`, `fuchsia`, `cyan`, `lime`, `orange`.
3. **Antes de hacer build o commit:** verificar que ningún archivo modificado introduzca clases de colores prohibidos.
