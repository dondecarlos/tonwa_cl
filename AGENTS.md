# AGENTS.md — Reglas Obligatorias de Trabajo (Tonwa Gym)

**OBLIGATORIO antes de leer código, editar archivos o ejecutar comandos:**
Lee completo **[PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md](./PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md)** — es el documento principal y fuente de verdad única del repositorio.

## Reglas Innegociables
1. **Orquestación Multiagente:** Para cambios medianos/grandes, divide el trabajo en paralelo (Agente Backend/D1 + Agente Frontend/UI + Agente Verificador en Chrome real).
2. **Build de Producción:** Compilar SIEMPRE con `NODE_ENV=production npx vite build --mode production` antes de `wrangler deploy`.
3. **Verificación Real:** Nunca declarar una tarea lista sin desplegar a `https://gym.tonwa.cl/` y verificar HTTP `200` + `0` errores de consola y `0` errores de red (`>= 400`) en Chrome real.
4. **Git:** `git commit` local permitido tras verificar; **PROHIBIDO `git push`** sin confirmación explícita del usuario.
5. **Estándar Visual y Horario:** Paleta `zinc` + `emerald`, bordes `1px`, `tabular-nums`, SVGs inline 16px, sin emojis crudos, modo claro y oscuro, y hora oficial `America/Santiago` (`lib/chile-time.ts`).
6. **Mejora Continua y Responsividad Obligatoria (Mobile + Tablet + Desktop):** Trabajar siempre con mentalidad de mejora continua (elevar claridad visual, orden modular y UX en cada entrega). Toda vista, tabla, calendario, modal y formulario DEBE ser 100% responsivo (`sm:` / `md:` / `lg:` / `xl:`, sin desbordes horizontales en móvil ni controles inaccesibles al tacto).
