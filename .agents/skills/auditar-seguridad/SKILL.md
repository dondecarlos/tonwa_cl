---
name: auditar-seguridad
description: Audita seguridad de cambios o rutas (autenticación, roles, entradas, secretos). Usar al tocar login, permisos, API o datos personales.
---

No modificar archivos. No leer `.env*`.

1. Leer `docs/SECURITY.md` y el código afectado.
2. Revisar: sesión y rol en cada ruta, validación de entradas, inyección SQL, datos expuestos en respuestas y logs, secretos en el código.
3. Reportar `archivo:línea — riesgo — cómo se explota — corrección`, ordenado por gravedad.
4. Indicar qué no se pudo comprobar.
