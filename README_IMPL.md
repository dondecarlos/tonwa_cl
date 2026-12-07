# Tonwa — Next.js + D1 + Cloudflare (En Construcción)

**Status:** SKELETON creado (API routes vacíos, DB no conectada).

## Estructura Creada

```
✓ app/
  ├── page.tsx (landing page)
  ├── api/
  │   ├── auth/
  │   │   ├── register/route.ts (esqueleto)
  │   │   └── login/route.ts (esqueleto)
  │   ├── asistentes/route.ts (esqueleto)
  │   └── reservas/route.ts (esqueleto)
✓ lib/
  ├── schema.ts (Drizzle schema D1 — LISTO)
  └── db.ts (cliente D1 — LISTO)
✓ wrangler.toml (configuración Cloudflare)
✓ .env.local (variables entorno)
```

## Próximos Pasos

### 1. Instalar Cloudflare CLI + crear D1 localmente
```bash
npm install -g wrangler
wrangler auth login
wrangler d1 create tonwa  # Crea DB local
```

### 2. Migraciones D1 (crear tablas)
```bash
npx drizzle-kit generate:sqlite --schema ./lib/schema.ts
npx wrangler d1 execute tonwa --file=drizzle/0000_*.sql --local
```

### 3. Implementar autenticación
- Instalar `bcryptjs` + `jsonwebtoken`
- Completar `lib/auth.ts` (hash, JWT)
- Completar `app/api/auth/register` y `login`

### 4. Implementar CRUD endpoints
- `app/api/asistentes/[id]/route.ts` (GET, PUT, DELETE)
- `app/api/reservas/[id]/route.ts` (GET, PUT, DELETE)
- Agregar middleware de autenticación

### 5. UI componentes (formularios, tablas)
- `components/LoginForm.tsx`
- `components/AsistenteForm.tsx`
- `components/ReservaForm.tsx`
- `app/dashboard/page.tsx`

### 6. Testing local
```bash
npm run dev  # Levanta servidor local
# Probar endpoints con curl o Postman
```

### 7. Deploy Cloudflare
```bash
npm run build
wrangler deploy
# Verifica en Cloudflare Pages dashboard
```

## Configuración Requerida

**wrangler.toml:**
- Reemplazar `database_id` con ID real de Cloudflare D1

**.env.local:**
- `JWT_SECRET` debe ser string aleatorio largo (mín 32 chars)
- `CLOUDFLARE_API_TOKEN` y `ACCOUNT_ID` para migrations

## Commands

```bash
npm run dev              # Dev local (port 3000)
npm run build            # Build Next.js
npm run type-check       # TypeScript check
npx drizzle-kit studio   # Visor DB local
wrangler deploy          # Deploy a Cloudflare
```

## Decisiones (Ver design.md)

- Next.js full-stack (frontend + backend integrados)
- D1 (SQLite gratis) vs MySQL
- JWT en HttpOnly cookies (seguridad XSS)
- Cloudflare Pages + Workers (100% nativo)

---

**Siguiente fase:** IMPLEMENTAR autenticación real + endpoints con DB.
