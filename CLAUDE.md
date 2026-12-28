# CLAUDE.md — Fuente de Verdad del Proyecto Tonwa Gym

Lee obligatoriamente **[AGENTS.md](./AGENTS.md)** y **[PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md](./PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md)** antes de iniciar cualquier tarea. `AGENTS.md` prevalece en orquestación, modelos y autorizaciones; el prompt aporta arquitectura y estado.

## Reglas Permanentes de Trabajo
- Usa coordinador y subagentes reales en carriles proporcionales a la tarea; no asignes agentes paralelos que no correspondan al scope.
- Aplica **mejora continua** en cada entrega (arquitectura limpia, patrones de diseño, UX clara y sin código redundante).
- **Responsividad obligatoria:** toda pantalla, tabla, calendario, tarjeta y modal debe funcionar perfecto en **móvil, tablet y escritorio** (sin desbordes horizontales).
- **Cero cierres sin evidencia:** corre build y validaciones locales aplicables. Deploy a `https://gym.tonwa.cl/` y certificación en Chrome de producción son gates separados que requieren autorización explícita.

@AGENTS.md
