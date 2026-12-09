# Arquitectura TONWA Gym

Estado: INCUBACIÓN. Última revisión: 2026-12-09.

Leyenda usada en toda la documentación: **[Implementado]** existe en el código; **[Objetivo]** está decidido pero aún no existe.

## 1. Diagrama de componentes

```
Navegador (React 19 + Tailwind 4)
        |  HTTPS  gym.tonwa.cl/*
        v
Cloudflare Edge ──► Worker "tonwa-gym"  (vinext: Next.js sobre Workers)
                        |-- ASSETS  (estáticos de /_next/static, servidos sin pasar por el Worker)
                        |-- app/api/*  (route handlers)
                        |-- lib/auth.ts (HMAC con Web Crypto)
                        v
                   D1  binding "DB"  (base tonwa-gym-db, SQLite)
```

| Componente | Tecnología | Ubicación |
|---|---|---|
| Frontend | Next.js 16.5 + React 19.3 + Tailwind 4.3 | `app/` |
| API | Route handlers de Next.js | `app/api/*/route.ts` |
| Adaptador Workers | `vinext` + `@vinext/cloudflare` | `wrangler.toml`, `dist-cf/` |
| Datos | Cloudflare D1 vía Drizzle ORM | `lib/schema.ts`, `migrations/` |
| Informes | jsPDF + autotable (PDF A4 institucional) | `lib/pdf-report.ts` |

## 2. Flujo de datos: login, token, endpoints

```
1. POST /api/auth/login { usuario, password }
2. Se compara con ADMIN_USER/ADMIN_PASSWORD (entorno); si no coincide, con la tabla usuarios (D1).
3. Se crea el token  base64url(payload).base64url(HMAC-SHA256)  con exp = ahora + 8 h.
4. El Worker responde 200 y fija la cookie auth-token (HttpOnly, SameSite=Strict, Secure en producción).
5. Cada llamada posterior envía la cookie. El handler llama a getSessionUserFromRequest():
   firma inválida o expirada -> 401; rol insuficiente -> 403.
6. El handler consulta D1 y registra en auditoria las acciones de escritura.
```

No se usa cabecera `Authorization`: la sesión vive solo en la cookie.

## 3. Destinos de despliegue

| Entorno | Comando | Destino |
|---|---|---|
| Desarrollo | `npm run dev` (Next) o `npm run dev:vinext` (puerto 3001) | local, usa `lib/db-local.ts` |
| Producción | `npm run deploy:vinext` | Worker `tonwa-gym`, ruta `gym.tonwa.cl/*`, zona `tonwa.cl` |

Detalle en `DEPLOYMENT.md`.

## 4. Límites de escalabilidad

| Recurso | Límite relevante | Implicancia |
|---|---|---|
| D1 | Escritura serializada por base (un solo escritor) y tamaño máximo por base según plan Cloudflare | Suficiente para un gimnasio (decenas de escrituras/min). Revisar si se suman sedes |
| Worker | CPU por petición acotada; sin estado entre peticiones | No guardar contadores en memoria: el rate limiting exige KV o Durable Objects |
| PDF | jsPDF corre en el Worker | Informes muy largos pueden agotar CPU; paginar por rango de fechas |
| Capacidad de turno | `capacidadMax` = 25 por defecto | La reserva debe ser atómica (ya lo es desde el commit 7394e40) |

Si crece a varias sedes: una base D1 por sede o columna `sede_id` en las tablas principales. No está decidido.

## 5. Decisiones

### ¿Por qué Cloudflare?
- La región de los usuarios es Chile; el borde de Cloudflare reduce la latencia sin operar servidores.
- D1 está en el mismo plano que el Worker: sin cadenas de conexión ni pool.
- El dominio `tonwa.cl` ya está en Cloudflare, así que la ruta y el TLS no requieren más configuración.
- Coste: el plan gratuito y el de pago cubren la carga prevista.
- Contrapartida: runtime restringido (Web Crypto, sin módulos nativos de Node). Por eso `lib/auth.ts` usa `crypto.subtle` y no `node:crypto`.

### ¿Por qué Next.js?
- Un solo repositorio para interfaz y API, con TypeScript compartido (tipos de `lib/schema.ts` llegan a la UI).
- `vinext` permite ejecutar la aplicación Next en Workers sin reescribirla.
- Contrapartida: la versión 16.5 tiene cambios incompatibles; consultar `node_modules/next/dist/docs/` antes de tocar convenciones (ver `AGENTS.md`).

### ¿Por qué Tailwind?
- Estilos junto al componente, sin hojas globales que crezcan sin control.
- Tailwind 4 purga el CSS no usado: el paquete queda pequeño, relevante para el borde.
- Contrapartida: clases largas en el JSX; mitigar extrayendo componentes.

## 6. Documentos relacionados

`API_DESIGN.md`, `DATABASE.md`, `SECURITY.md`, `MONITORING.md`, `DEPLOYMENT.md`.
