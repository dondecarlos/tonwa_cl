# Despliegue

Estado: INCUBACIÓN. El despliegue manual existe; la automatización con GitHub Actions es **[Objetivo]** (no hay `.github/workflows/` en el repositorio).

## 1. Build

| Comando | Qué hace |
|---|---|
| `npm run build` | Build de Next.js (verificación local; no genera el bundle de Workers) |
| `npm run build:vinext` | Build con Vite para Workers; produce `dist-cf/bundle` y `dist-cf/assets`, que `wrangler.toml` referencia |
| `npm run deploy:vinext` | Compila y publica el Worker `tonwa-gym` |
| `npm run lint` | ESLint |

Antes de publicar: `npm run lint && npm run build:vinext`. Las pruebas E2E están en Playwright (`@playwright/test`).

## 2. Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `ADMIN_USER` | Sí | Usuario administrador de entorno |
| `ADMIN_PASSWORD` | Sí | Su contraseña; admite `sha256:<hex>`. Preferir el formato hash |
| `AUTH_SECRET` | **Sí en producción** | Clave HMAC de las sesiones. No está en la lista original, pero sin ella se usa un secreto derivado o por defecto (ver `SECURITY.md`) |
| `DATABASE_URL` | Solo desarrollo local | Usada por el cliente libSQL de `lib/db-local.ts`. En Workers la base llega por el binding D1 `DB`, no por URL |

Cargar secretos en Cloudflare, nunca en el repositorio:

```bash
npx wrangler secret put ADMIN_USER
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put AUTH_SECRET     # openssl rand -base64 48
```

Generar hash para `ADMIN_PASSWORD`: `printf '%s' 'MiClave' | shasum -a 256` y anteponer `sha256:`.

## 3. Base de datos

```bash
npx wrangler d1 migrations apply tonwa-gym-db --remote
```

Aplicar las migraciones **antes** de publicar el Worker que las necesita. Migraciones pendientes hoy en el árbol de trabajo: `0009_plan_maestro_modulos.sql` (sin commitear).

## 4. Liberación

### Actual (manual)
1. `git switch main && git pull`
2. `npm ci && npm run lint && npm run build:vinext`
3. Migraciones remotas si las hay.
4. `npm run deploy:vinext`
5. Verificar: `curl -i https://gym.tonwa.cl/api/auth/status` y un login real.

### Objetivo (GitHub Actions)
Push a `main` -> workflow -> despliegue automático.

```yaml
# .github/workflows/deploy.yml  (por crear)
name: deploy
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm run build:vinext
      - run: npx wrangler d1 migrations apply tonwa-gym-db --remote
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
      - run: npm run deploy:vinext
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

Requiere crear los secretos `CLOUDFLARE_API_TOKEN` (permisos Workers y D1) y `CLOUDFLARE_ACCOUNT_ID` en GitHub. Recomendado proteger `main` y exigir revisión.

## 5. Rollback

1. `git revert <sha>` del commit defectuoso y push a `main`; el flujo vuelve a desplegar la versión anterior.
2. Urgente, sin esperar el flujo: `npx wrangler rollback` (vuelve a la versión previa del Worker).
3. **La base de datos no se revierte con el código.** Las migraciones son hacia adelante; si una migración falló, escribir una migración correctiva (por ejemplo `0011_...`). Antes de migraciones destructivas, exportar: `npx wrangler d1 export tonwa-gym-db --remote --output backup.sql`.
4. Tras el rollback, verificar con el login real y registrar el incidente en `bitacora_incidentes`.

## 6. Lista de comprobación pre-release

- [ ] `AUTH_SECRET` definido en producción
- [ ] Migraciones aplicadas y probadas en `--local`
- [ ] Lint y build sin errores
- [ ] Sin cambios de código sin documentación en el mismo commit
- [ ] `app/api/debug/env` retirado o protegido
