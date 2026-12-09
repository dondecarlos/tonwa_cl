# Deploy Sala de Máquinas a Cloudflare Workers (Vinext + D1)

## Requisitos
- Cuenta de Cloudflare (tier gratuito compatible)
- Dominio `gym.tonwa.cl` gestionado en Cloudflare DNS
- `wrangler` CLI autenticado (`npx wrangler login`) o deploy automático vía GitHub → Cloudflare Workers
- Node.js y dependencias instaladas (`npm install` en `tonwa_cl/`)

## Arquitectura (Single Worker)
- **Worker**: `tonwa-gym` (`wrangler.toml` y `cloudflare.config.ts`)
- **Base de datos D1**: `tonwa-gym-db` (binding `DB`)
- **Sin service binding externo**: No usa `response-store` separado ni Workers "Hello World"

---

## Pasos de Despliegue

### 1. Autenticarse con Cloudflare (si despliegas vía CLI)
```bash
npx wrangler login
```

### 2. Crear la base de datos D1 en Cloudflare
```bash
npx wrangler d1 create tonwa-gym-db
```
Copiar el `database_id` generado por Cloudflare y actualizar:
- `tonwa_cl/wrangler.toml`:
  ```toml
  [[d1_databases]]
  binding = "DB"
  database_name = "tonwa-gym-db"
  database_id = "<YOUR_D1_DATABASE_ID>"
  migrations_dir = "migrations"
  ```
- (Opcional si se requiere UUID explícito en `cf`) `tonwa_cl/cloudflare.config.ts`:
  ```ts
  DB: bindings.d1({ name: "tonwa-gym-db", id: "<YOUR_D1_DATABASE_ID>" })
  ```

### 3. Ejecutar migraciones en D1 (remoto)
```bash
npx wrangler d1 execute tonwa-gym-db --remote --file=migrations/0001_init.sql
```

### 4. Configurar Variables de Ambiente en Cloudflare Workers
En **Cloudflare Dashboard → Workers & Pages → `tonwa-gym` → Settings → Variables and Secrets**:
- `ADMIN_USER`: `admin` (o usuario definido)
- `ADMIN_PASSWORD`: contraseña fuerte (mínimo 12 caracteres, distinta a `admin`)
- `NODE_ENV`: `production`

*(Nota: `.env.local` contiene solo valores no secretos para desarrollo local.)*

### 5. Build local de verificación
```bash
npm run build
```

### 6. Desplegar Worker `tonwa-gym`

**Opción A — CLI (`vinext` + Cloudflare Workers):**
```bash
npm run deploy:vinext
```

**Opción B — Cloudflare Dashboard (GitHub auto-deploy):**
1. **Workers & Pages → Create application → Connect to Git** (`dondecarlos/tonwa-cl`, rama `main`).
2. **Project name**: `tonwa-gym`
3. **Root directory**: `tonwa_cl`
4. **Build command**: `npm run build`
5. **Deploy command**: `npm run deploy:vinext`

### 7. Configurar Dominio Custom (`gym.tonwa.cl`)
1. Ir a **Cloudflare Dashboard → Workers & Pages → `tonwa-gym` → Settings → Domains & Routes**.
2. Agregar Custom Domain: `gym.tonwa.cl`.
3. Verificar que el registro DNS en `tonwa.cl` apunte correctamente (Cloudflare gestiona el registro automáticamente al añadir el Custom Domain).

---

## Verificación Post-Deploy

```bash
curl https://gym.tonwa.cl/api/asistentes
# Debe devolver JSON válido, nunca "Hello world"

curl -I https://gym.tonwa.cl/
# Debe responder HTTP 200 con HTML de la aplicación
```

**Features operativas esperadas:**
- Login protegido con `ADMIN_USER` / `ADMIN_PASSWORD`
- Dashboard con tabla de asistentes y cupos por turno
- Validación de RUT chileno y registro de alumnos nuevos
- Persistencia remota en Cloudflare D1 (`tonwa-gym-db` vía binding `DB`)
- Edición y eliminación de asistencias
