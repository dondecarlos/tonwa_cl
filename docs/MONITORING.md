# Monitoreo y observabilidad

Estado: PROPUESTO. Hoy el código solo usa `console.error` con texto libre; nada de lo siguiente está implementado salvo donde se indique.

## 1. Logging

Flujo: Worker -> `console.log` (JSON de una línea) -> Workers Logs / Cloudflare Logpush -> destino (R2 o servicio de logs).

Activación en `wrangler.toml`:

```toml
[observability]
enabled = true
```

Formato estructurado **[Objetivo]**, un objeto por línea:

```json
{"ts":"2026-12-09T14:05:00.000Z","level":"warn","event":"login_failed","requestId":"a1b2c3","route":"/api/auth/login","status":401,"usuario":"jperez","ms":42}
```

| Campo | Regla |
|---|---|
| `level` | `info`, `warn`, `error` |
| `event` | Nombre estable en snake_case (`login_failed`, `db_error`, `turno_lleno`) |
| `requestId` | Mismo valor que `meta.requestId` de la respuesta de API |
| `usuario` | Solo el nombre de usuario |

Prohibido registrar: contraseñas, tokens, cookies, valor de `AUTH_SECRET`, cuerpo completo de peticiones.

## 2. Métricas clave

| Métrica | Cómo se obtiene | Para qué |
|---|---|---|
| Tasa de errores 5xx | Cloudflare Analytics (Workers) | Salud general |
| Latencia p50 / p95 / p99 | Analytics del Worker o campo `ms` del log | Experiencia de uso |
| Tiempo de consultas D1 | Medir alrededor de cada consulta; D1 muestra métricas en el panel | Detectar índices faltantes |
| Fallos de login | Conteo de `event=login_failed` por IP y por usuario | Fuerza bruta |
| 429 emitidos | Conteo de status 429 | Calibrar límites |
| Cupo de turnos | `capacidadActual / capacidadMax` | Operación del negocio |

## 3. Umbrales de alerta

Valores iniciales; ajustar tras un mes de datos reales.

| Alerta | Condición | Severidad | Acción |
|---|---|---|---|
| Errores 5xx | > 2 % de peticiones en 5 min | Crítica | Revisar logs; evaluar rollback (`DEPLOYMENT.md`) |
| Latencia | p95 > 800 ms durante 10 min | Alta | Revisar consultas D1 e índices |
| Consulta D1 lenta | Una consulta > 500 ms, 5 veces en 10 min | Media | Revisar plan de consulta |
| Login fallido | > 10 fallos desde una IP en 5 min, o > 5 sobre un mismo usuario | Alta | Bloquear IP en Cloudflare WAF; revisar cuenta |
| Worker caído | Sondeo a `/api/auth/status` sin respuesta 2 veces seguidas (1 min) | Crítica | Revisar estado de Cloudflare y último despliegue |
| Tamaño de D1 | > 70 % del límite del plan | Media | Archivar `auditoria` |

Canal: correo o webhook de Cloudflare Notifications; definir responsable de guardia.

## 4. Verificación manual rápida

```bash
curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" https://gym.tonwa.cl/api/auth/status
npx wrangler tail tonwa-gym --format json
```
