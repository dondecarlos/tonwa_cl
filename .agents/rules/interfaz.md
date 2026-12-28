---
trigger: glob
globs: "components/**/*.tsx, app/**/*.tsx"
description: Reglas para componentes y pantallas.
paths:
  - "components/**/*.tsx"
  - "app/**/*.tsx"
---

# Interfaz

- Colores: solo los de `.agents/rules/paleta-visual-estricta.md`.
- Funcionar en móvil, tablet y escritorio, sin desbordes horizontales.
- Modo claro y oscuro; `tabular-nums` en cifras; sin emojis crudos.
- Estados de carga, vacío y error.
