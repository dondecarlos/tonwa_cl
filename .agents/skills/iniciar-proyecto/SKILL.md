---
name: iniciar-proyecto
description: Completa AGENTS.md y docs/ARCHITECTURE.md a partir del repositorio real. Usar una vez al incorporar la plantilla a un proyecto, o cuando figuren campos PENDIENTE.
---

1. Leer manifiestos, README, configuración de CI y la estructura de carpetas. No leer `.env` ni secretos.
2. Completar los campos PENDIENTE de `AGENTS.md`, `docs/ARCHITECTURE.md` solo con datos comprobados en archivos del repositorio.
3. Lo que no se pueda comprobar queda PENDIENTE y se le pregunta a la persona.
4. Ejecutar `scripts/verificar.sh`. Si no detecta los comandos del proyecto, proponer `scripts/verificar.local.sh`.
5. Si ya existían otras instrucciones (`CLAUDE.md`, `GEMINI.md`, `.claude/`, `.agents/`), listar contradicciones o duplicados con `archivo:línea`. No borrarlas.
6. Entregar: qué se completó, qué quedó PENDIENTE y la salida real de la verificación.
