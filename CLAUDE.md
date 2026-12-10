# CLAUDE.md — Fuente de Verdad del Proyecto Tonwa Gym

Lee obligatoriamente **[PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md](./PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md)** y **[AGENTS.md](./AGENTS.md)** antes de iniciar cualquier tarea.

## Reglas Permanentes de Trabajo
- Trabaja siempre de forma **orquestada con subagentes en paralelo** (Backend/D1 + Frontend/UI + Verificador/Auditor).
- Aplica **mejora continua** en cada entrega (arquitectura limpia, patrones de diseño, UX clara y sin código redundante).
- **Responsividad obligatoria:** toda pantalla, tabla, calendario, tarjeta y modal debe funcionar perfecto en **móvil, tablet y escritorio** (sin desbordes horizontales).
- **Cero cierres sin evidencia:** compila con `NODE_ENV=production`, despliega a `https://gym.tonwa.cl/` y certifica `0` errores en Chrome real antes de declarar completado.
