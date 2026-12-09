# Diseño de API

Estado: INCUBACIÓN (el estándar es **[Objetivo]**; el código actual no lo cumple todavía).

## 1. Situación actual vs. estándar

| Aspecto | Hoy **[Implementado]** | Estándar **[Objetivo]** |
|---|---|---|
| Éxito | Forma libre por endpoint. Login: `{ success, message, user }` | Envelope único (sección 2) |
| Error | `{ error: "texto" }` | Envelope con `error.code` y `error.message` |
| Rate limiting | No existe | Sección 4 |
| Versionado | No existe | Sección 5 |

Migración: adoptar el envelope endpoint por endpoint con un helper común (`lib/api-response.ts`, por crear) y avisar al frontend en el mismo cambio, porque hoy la UI lee `error` como texto.

## 2. Formato de respuesta

```json
{
  "success": true,
  "data": {},
  "error": null,
  "timestamp": "2026-12-09T14:05:00.000Z",
  "meta": {}
}
```

| Campo | Tipo | Regla |
|---|---|---|
| `success` | boolean | `true` para 2xx |
| `data` | objeto, arreglo o `null` | `null` si hay error |
| `error` | `{ code, message, details? }` o `null` | `null` si hay éxito |
| `timestamp` | string ISO 8601 UTC | Hora del servidor |
| `meta` | objeto | Paginación, `requestId`. Puede ir vacío |

Éxito con lista (`GET /api/alumnos?page=1&pageSize=20`):

```json
{
  "success": true,
  "data": [{ "id": 12, "rut": "12345678-9", "nombre": "Ana Rojas", "edad": 24, "estado": "activo" }],
  "error": null,
  "timestamp": "2026-12-09T14:05:00.000Z",
  "meta": { "page": 1, "pageSize": 20, "total": 143, "requestId": "a1b2c3" }
}
```

Error de validación (422):

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "RUT_INVALIDO",
    "message": "El RUT ingresado no es válido",
    "details": { "campo": "rut" }
  },
  "timestamp": "2026-12-09T14:05:00.000Z",
  "meta": { "requestId": "a1b2c3" }
}
```

Error de permisos (403):

```json
{
  "success": false,
  "data": null,
  "error": { "code": "ROL_INSUFICIENTE", "message": "Acceso denegado: se requiere rol administrador" },
  "timestamp": "2026-12-09T14:05:00.000Z",
  "meta": {}
}
```

## 3. Códigos de estado

| Código | Cuándo | Ejemplo real |
|---|---|---|
| 200 | Lectura o actualización correcta | Login exitoso |
| 201 | Recurso creado | Alta de usuario, reserva |
| 400 | Cuerpo ausente, mal formado o campos obligatorios vacíos | Login sin `usuario` |
| 401 | Sin cookie, firma inválida, token vencido o credenciales erróneas | `Credenciales inválidas` |
| 403 | Sesión válida, rol insuficiente | `usuario` llama a `POST /api/usuarios` |
| 404 | Recurso inexistente | `GET /api/alumnos/99999999-9` |
| 422 | Formato correcto, regla de negocio violada | RUT con dígito verificador erróneo, turno lleno |
| 429 | Límite de peticiones superado (incluye cabecera `Retry-After`) | 6.º login fallido en 5 min |
| 500 | Error no controlado; nunca exponer el detalle interno | Falla de D1 |

Diferencia 400/422: 400 significa que la petición no se puede interpretar; 422 significa que se entendió pero el negocio la rechaza.

## 4. Límites de tasa **[Objetivo]**

| Alcance | Límite | Clave | Respuesta al exceder |
|---|---|---|---|
| `POST /api/auth/login` | 5 intentos / 5 min | IP + usuario | 429 con `Retry-After` |
| Resto de `/api/*` autenticado | 100 / min | usuario de la sesión | 429 |

Implementación propuesta: Workers Rate Limiting binding o KV con contador por ventana. No usar memoria del Worker: no se comparte entre instancias.

## 5. Versionado

- Estrategia: prefijo en la ruta, `/api/v1/...`.
- Hoy las rutas no tienen versión y se consideran `v1` implícita. Al introducir `v2`, `/api/*` sin prefijo se mantiene como alias de `v1` durante dos releases y devuelve la cabecera `Deprecation: true`.
- Cambio compatible (campo nuevo opcional): no sube versión. Cambio de contrato (renombrar o quitar campo, cambiar semántica): requiere RFC y nueva versión.

## 6. Convenciones

- Fechas `YYYY-MM-DD`, horas `HH:mm`, marcas de tiempo ISO 8601 UTC. Hora local de negocio: `America/Santiago` (ver `lib/chile-time.ts`).
- RUT sin puntos y con guion: `12345678-9`.
- Nombres de campo: los de tablas antiguas están en camelCase (`alumnoId`) y los nuevos en snake_case (`espacio_id`). No unificar sin migración.
