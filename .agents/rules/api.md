---
trigger: glob
globs: "app/api/**/*.ts"
description: Reglas para los route handlers de la API.
paths:
  - "app/api/**/*.ts"
---

# API

- Toda ruta declara su rol mínimo: 401 sin sesión, 403 con rol insuficiente.
- Roles: `usuario`, `digitador`, `administrador`.
- 400 petición no interpretable; 422 regla de negocio violada; nunca exponer el detalle interno en un 500.
- El frontend lee hoy `error` como texto: cambiar el formato de respuesta exige actualizarlo en el mismo cambio.
- Contrato y estado actual frente al objetivo: `docs/API_DESIGN.md`. Seguridad: `docs/SECURITY.md`.
