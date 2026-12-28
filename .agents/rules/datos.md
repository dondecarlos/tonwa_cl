---
trigger: glob
globs: "lib/schema.ts, lib/db*.ts, migrations/**"
description: Reglas para esquema, migraciones y acceso a datos.
paths:
  - "lib/schema.ts"
  - "lib/db*.ts"
  - "migrations/**"
---

# Datos

- Nunca editar una migración ya aplicada: crear la siguiente.
- Probar la migración en local antes; aplicarla en remoto solo con autorización explícita.
- Fechas `YYYY-MM-DD`, horas `HH:mm`, marcas de tiempo ISO 8601 UTC. Hora de negocio: `America/Santiago` (`lib/chile-time.ts`).
- No unificar nombres camelCase y snake_case sin migración.
- Detalle: `docs/DATABASE.md`.
