# Seguridad

Estado: INCUBACIÓN. Cada control está marcado como **[Implementado]** u **[Objetivo]**.

## 1. Autenticación

| Aspecto | Valor | Estado |
|---|---|---|
| Token | `base64url(payload).base64url(HMAC-SHA256)`; payload `{ usuario, nombre, rol, exp }` | Implementado (`lib/auth.ts`) |
| Vigencia | 8 horas (`SESSION_DURATION_SECONDS`) | Implementado |
| Cookie | `auth-token`, `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` solo si `NODE_ENV=production` | Implementado |
| Comparación | Tiempo constante (`constantTimeEqual`) para firma y contraseña | Implementado |
| Verificación | Firma y `exp` en cada petición; el rol viaja en el token | Implementado |
| Revocación | No existe. Desactivar un usuario no invalida su token hasta que expire (máx. 8 h) | Riesgo conocido |

Orígenes de credenciales: (1) administrador de entorno `ADMIN_USER`/`ADMIN_PASSWORD`, aceptando `sha256:<hex>` o texto plano; (2) tabla `usuarios` con `activo = 1`.

### Riesgos abiertos que el equipo debe conocer

1. **Hash de contraseña sin sal.** `password_hash` es SHA-256 simple. Una filtración de la base permite ataque por diccionario muy rápido. Objetivo: PBKDF2 (Web Crypto) con sal por usuario y 100.000+ iteraciones, con migración en el siguiente login exitoso.
2. **Secreto de firma con valor por defecto.** Si falta `AUTH_SECRET`, `getAdminCredentials` usa `tonwa-session-<ADMIN_PASSWORD>` o, sin contraseña, `tonwa-dev-secret-change-in-prod`. Cualquiera que conozca ese texto puede forjar tokens de administrador. Objetivo: fallar al arrancar en producción si `AUTH_SECRET` no está definido.
3. **Sin rate limiting en login.** Ver `API_DESIGN.md` sección 4.
4. **`app/api/debug/env/route.ts` existe.** Verificar que no exponga valores de entorno y retirarlo o protegerlo con rol administrador antes de producción.

## 2. Matriz RBAC

Roles: `usuario`, `digitador`, `administrador` (`admin` se normaliza a `administrador`). Matriz derivada de las comprobaciones reales en `app/api`:

| Recurso / acción | usuario | digitador | administrador |
|---|:-:|:-:|:-:|
| Iniciar y cerrar sesión, ver estado | Sí | Sí | Sí |
| Consultar alumnos, calendario, reservas | Sí | Sí | Sí |
| Registrar asistentes (`/api/asistentes`, POST, PUT) | No | Sí | Sí |
| Consultar auditoría (`/api/auditoria`) | No | Sí | Sí |
| Gestionar usuarios (`/api/usuarios`) | No | No | Sí |
| Editar parámetros (`/api/parametros`) | No | No | Sí |

Los permisos de lectura de alumnos, calendario y reservas del rol `usuario` deben confirmarse endpoint por endpoint; la tabla refleja la intención y las rutas revisadas (asistentes, auditoría, usuarios, parámetros). Auditar el resto antes de dar la matriz por cerrada.

Regla: toda ruta nueva declara su rol mínimo y devuelve 401 sin sesión y 403 con rol insuficiente. Hoy cada handler repite la comprobación; centralizarla en un helper `requireRole()` es una mejora pendiente.

## 3. Endurecimiento

| Control | Estado | Detalle |
|---|---|---|
| CORS | Objetivo | Mismo origen (`gym.tonwa.cl`); no habilitar `Access-Control-Allow-Origin: *`. `SameSite=Strict` ya limita CSRF |
| CSP | Objetivo | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'`. Configurar en `next.config.ts` y probar con Playwright |
| Cabeceras | Objetivo | `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` |
| Rate limiting | Objetivo | Login 5/5 min; API 100/min |
| Política de contraseñas | Objetivo | Mínimo 10 caracteres, validación en `POST /api/usuarios` y cambio; rechazar contraseñas comunes |
| Validación de entrada | Parcial | Tipos y roles validados; RUT con `lib/rut.ts` |
| SQL | Implementado | Drizzle y consultas parametrizadas; no concatenar entradas en SQL |
| Auditoría | Implementado | Acciones de escritura en `auditoria` |
| Secretos | Implementado | Solo en variables de entorno de Cloudflare, nunca en el repositorio |

## 4. Respuesta ante incidentes

1. Sospecha de filtración del secreto: rotar `AUTH_SECRET` (`wrangler secret put AUTH_SECRET`). Invalida todas las sesiones.
2. Cuenta comprometida: poner `activo = 0` y rotar `AUTH_SECRET` para cortar el token vigente.
3. Registrar el hecho en `bitacora_incidentes` con categoría `seguridad`.
