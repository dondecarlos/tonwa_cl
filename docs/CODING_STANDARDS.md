# Estándares de código

- TypeScript con tipos explícitos; evitar `any`.
- Reutilizar lo que ya existe en `lib/` y `components/` antes de crear algo nuevo.
- Validar toda entrada externa; RUT sin puntos y con guion (`lib/rut.ts`).
- No registrar contraseñas, tokens ni datos personales.
- Antes de cerrar un cambio: `bash scripts/verificar.sh`.
