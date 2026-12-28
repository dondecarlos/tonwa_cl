---
name: revisar-codigo
description: Revisa cambios de código contra los criterios de aceptación y busca errores. Usar antes de dar una tarea por terminada o al revisar un merge request.
---

No modificar archivos.

1. Leer el diff completo y el código que lo llama.
2. Buscar, en este orden: errores de lógica, seguridad y permisos, pérdida de datos, casos límite, pruebas faltantes, complejidad innecesaria.
3. Reportar cada hallazgo como `archivo:línea — problema — cómo se produce — corrección`.
4. No reportar gustos de estilo.
5. Veredicto: APROBADO, APROBADO CON RIESGOS o RECHAZADO, y qué no se pudo comprobar.
