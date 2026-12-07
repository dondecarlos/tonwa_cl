# Deploy Sala de Máquinas a Cloudflare Pages

## Requisitos
- Cloudflare account (gratis)
- Dominio gym.tonwa.cl en Cloudflare (ya configurado)
- `wrangler` CLI autenticado

## Pasos

### 1. Autenticarse con Cloudflare
```bash
wrangler login
```

### 2. Crear D1 Database en Cloudflare (Remote)
```bash
wrangler d1 create tonwa --remote
# Guardará el ID en wrangler.toml
```

### 3. Ejecutar migrations en D1
```bash
wrangler d1 execute tonwa --remote --file=migrations/0001_init.sql
```

### 4. Actualizar wrangler.toml con ID de BD
```toml
[[env.production.d1_databases]]
binding = "DB"
database_name = "tonwa"
id = "<ID_DE_CLOUDFLARE>"
```

### 5. Build
```bash
npm run build
```

### 6. Deploy a Cloudflare Pages
```bash
wrangler pages deploy .next/static --project-name=tonwa-gym
```

### 7. Configurar dominio en Cloudflare Dashboard
- Ir a: Cloudflare Dashboard → Pages
- Proyecto: tonwa-gym
- Ir a Settings → Domain
- Custom domain: gym.tonwa.cl
- Verifier CNAME en DNS de Cloudflare

## Post-Deploy

**URL Live:**
```
https://gym.tonwa.cl
```

**Credenciales Demo:**
- Usuario: admin
- Password: admin

**Features Operativas:**
✓ Login
✓ Dashboard con tabla de asistentes
✓ Registro de alumnos nuevos
✓ DB SQLite (D1) sincronizada
✓ ABM (edit/delete asistencias)

## Limpieza Local
```bash
rm tonwa.db migrations/  # Optional
```
