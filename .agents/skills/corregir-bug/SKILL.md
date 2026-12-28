---
name: corregir-bug
description: Corrige un error encontrando su causa raíz. Usar ante fallos, pruebas rotas o comportamiento inesperado.
---

1. Reproducir el error y mostrar la salida real. Si no se puede, decir qué falta.
2. Trazar la causa hasta el archivo y la línea. Revisar quién más llama esa función.
3. Escribir una prueba que falle por ese error, si el proyecto tiene pruebas.
4. Corregir la causa, no el síntoma, con el cambio mínimo.
5. Ejecutar `scripts/verificar.sh`.
6. Tras dos intentos fallidos con el mismo resultado, detenerse y explicar qué se descartó.
