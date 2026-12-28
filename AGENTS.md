# AGENTS.md — Reglas Obligatorias de Trabajo (Tonwa Gym)

**OBLIGATORIO antes de leer código, editar archivos o ejecutar comandos:**
Lee completo **[PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md](./PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md)** para arquitectura y contexto. Este `AGENTS.md` rige el flujo, equipo, selección de modelos y autorizaciones; sus protecciones prevalecen si el prompt sugiere otra conducta. La documentación de arquitectura no autoriza por sí misma migraciones remotas, despliegues, commits ni otras acciones externas.

## Reglas Innegociables
1. **Orquestación Multiagente obligatoria:** Toda tarea usa coordinador + al menos un subagente real. El coordinador realiza ENTENDER directamente y un agente de solo lectura corrobora alcance/riesgos; en cambios, asigna ownership distinto para exploración, implementación y revisión/QA independiente. No permitas ediciones simultáneas sobre la misma superficie ni simules agentes.
2. **Equipo de skills y modelos:** Lee pstack `swarm/SKILL.md` y usa el runtime nativo para subagentes; consulta solo Subagents de `poteto-mode`, sin activar sus defaults globales. Activa Ponytail `full`. Usa gstack `$office-hours` y `$review` (pasa `GSTACK_OFFLINE=1` a sus comandos si no hay autorización de red); para QA solo lectura consulta `qa-only/SKILL.md` local o usa validación nativa autorizada, sin afirmar que está instalada. `$qa` puede modificar/proponer commit, así que solo lo usa el implementador con autorización. No fijes modelo/proveedor: selecciona por rol/riesgo, prefiere modelos distintos para revisión y registra modelo efectivo o no expuesto. Si faltan subagentes reales o skill, marca BLOQUEADA. El coordinador conserva alcance, autorización, evidencia, rollback y veredicto.
3. **Setup Codex desde fuentes locales:** En este equipo las fuentes están en `/Users/carlos.diaz/Sentra/ABC/github/{gstack,pstack,skills,ponytail}`; en otros usa `TEAM_AGENT_ASSETS` o las skills del host. No clones ni descargues. Matt se identifica como `mattpocock-skills@mattpocock`. Ponytail se usa desde su plugin activo o skills locales; su marketplace local apunta al origen remoto y no debe agregarse como local:
   ```sh
   TEAM_AGENT_ASSETS="${TEAM_AGENT_ASSETS:-/Users/carlos.diaz/Sentra/ABC/github}"
   "$TEAM_AGENT_ASSETS/gstack/setup" --host codex --global --yes
   for skill in swarm tdd poteto-mode; do if [ ! -f "$HOME/.agents/skills/$skill/SKILL.md" ]; then mkdir -p "$HOME/.agents/skills" && cp -R "$TEAM_AGENT_ASSETS/pstack/skills/$skill" "$HOME/.agents/skills/$skill"; fi; done
   if [ ! -f "$HOME/.agents/pstack-models.md" ]; then printf '%s\n' 'swarm workers: auto' > "$HOME/.agents/pstack-models.md"; fi
   codex plugin marketplace add "$TEAM_AGENT_ASSETS/skills" # si mattpocock no está registrado
   codex plugin add mattpocock-skills@mattpocock # si plugin no está instalado
   for skill in ponytail ponytail-review; do if [ ! -f "$HOME/.agents/skills/$skill/SKILL.md" ]; then mkdir -p "$HOME/.agents/skills" && cp -R "$TEAM_AGENT_ASSETS/ponytail/skills/$skill" "$HOME/.agents/skills/$skill"; fi; done
   ```
   Revisa `.../gstack/setup --status` antes de instalar; setup puede descargar Bun/Chromium, así que no lo ejecutes si requiere descargas sin autorización. Revisa marketplaces/plugins antes de registrar o instalar y las skills por `SKILL.md`. Acepta hooks desde `/hooks` e inicia un hilo nuevo. Esto configura Codex, no otros hosts. Si falta fuente local, marca BLOQUEADA.
4. **Build de Producción:** Compilar SIEMPRE con `NODE_ENV=production npx vite build --mode production` antes de `wrangler deploy`.
5. **Verificación Real:** No declares lista la publicación sin comprobar HTTP `200`, cero errores de consola y cero errores de red (`>= 400`) en Chrome real. El despliegue a `https://gym.tonwa.cl/` es una acción externa y requiere autorización explícita del usuario; si falta, deja la verificación de producción como PENDIENTE/BLOQUEADA y reporta únicamente la validación local realizada.
6. **Git:** commit local solo con autorización explícita y tras verificar. El usuario ejecuta acciones hacia remoto; **PROHIBIDO `git push`** sin su confirmación explícita.
7. **Estándar Visual Estricto (PROHIBIDO agregar colores nuevos):** Usar ÚNICAMENTE la paleta oficial ya establecida: `white` / `zinc` (superficies, bordes `1px` y texto en modo claro/oscuro), `emerald` (acción principal y estado positivo), `amber` (alerta/pendiente) y `red` (error/rechazo). **PROHIBIDO** introducir familias de colores nuevas (`slate`, `sky`, `indigo`, `teal`, `rose`, `violet`, `purple`, `pink`, `fuchsia`, `cyan`, `lime`). Mantener `tabular-nums`, SVGs inline 16px, sin emojis crudos, modo claro/oscuro y hora oficial `America/Santiago` (`lib/chile-time.ts`).
8. **Mejora Continua y Responsividad Obligatoria (Mobile + Tablet + Desktop):** Trabajar siempre con mentalidad de mejora continua (elevar claridad visual, orden modular y UX en cada entrega). Toda vista, tabla, calendario, modal y formulario DEBE ser 100% responsivo (`sm:` / `md:` / `lg:` / `xl:`, sin desbordes horizontales en móvil ni controles inaccesibles al tacto).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Verificación y skills

- Antes de cerrar un cambio: `bash scripts/verificar.sh` (tipos, lint y build; no despliega ni ejecuta e2e).
- Skills en `.agents/skills/`: `especificar`, `disenar`, `corregir-bug`, `revisar-codigo`, `revisar-diseno`.
- Revisión independiente: agente `revisor`.

## Reglas por área (leer antes de editar)

- `app/api/**`: `.agents/rules/api.md`
- `lib/schema.ts`, `lib/db*.ts`, `migrations/**`: `.agents/rules/datos.md`
- `components/**`, `app/**/*.tsx`: `.agents/rules/interfaz.md` y `.agents/rules/paleta-visual-estricta.md`
- Seguridad: skill `auditar-seguridad` o agente `auditor-seguridad`.
