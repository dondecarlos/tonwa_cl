# Modelo de Amenazas y Matriz RBAC — Tonwa Gym (`tonwa_cl`)

- **Estado:** **APROBADO (24 de diciembre de 2026)**
- **Autoridad:** Matriz RBAC aprobada por el responsable del proyecto para Tramo 2 (P4–P6, P11–P15, P17–P18).
- **Fecha:** 24 de diciembre de 2026
- **Fuentes contrastadas:** Código real en `app/api/**/route.ts` (49 archivos), `lib/auth.ts`, `lib/api-errors.ts`, `lib/permisos.ts` (`DEFAULT_MATRIX`), `lib/roles-permisos.ts` (`DEFAULT_ROLES_PERMISOS`) y `docs/SECURITY.md`.

---

## 1. Activos, Actores y Fronteras de Confianza

### Activos críticos
1. **Datos personales (PII):** alumnos (`rut`, nombre, edad, historial de ingresos), responsables (`rut`, teléfono, correo), usuarios del sistema (`usuario`, `password_hash`, rol).
2. **Operación del gimnasio:** asistencias, cupos, reservas de espacios, llaves/observaciones, turnos laborales, inventario, mantenimiento, bitácora de incidentes y tickets internos.
3. **Comunicaciones:** bandeja `correos_recibidos` (`carlos@tonwa.cl`), envío vía Resend (`RESEND_API_KEY`).
4. **Secretos y sesiones:** `AUTH_SECRET`, `ADMIN_USER`, `ADMIN_PASSWORD`, cookie `auth-token` (HMAC-SHA256, `HttpOnly`, `SameSite=Strict`, 8 h).

### Actores
- **Anónimo (sin sesión):** solo debe poder invocar `/api/auth/login`, `/api/auth/logout` y `/api/auth/status` (que retorna `200 { authenticated: false, user: null }`).
- **`usuario`:** perfil de consulta/autoservicio acotado. **Alcance exacto pendiente de aprobación humana.**
- **`digitador`:** operador de sala (asistencia, reservas, inventario, mantenimiento, personal, bitácora, tickets).
- **`administrador`:** configuración global (`usuarios`, `roles-permisos`, `parametros`, `espacios`, `dias-especiales`, `correo`, `debug/env`).

### Fronteras de confianza y riesgos estructurales
1. **Desacople UI vs. API:** `lib/permisos.ts` y `lib/roles-permisos.ts` solo controlan visibilidad en el frontend; las rutas `app/api/**` no consultan la tabla `roles_permisos` y casi todos los `GET` aceptan cualquier sesión (incluido `usuario`), exponiendo datos que la UI oculta.
2. **Desacople `docs/SECURITY.md` vs. código/UI:** `docs/SECURITY.md` lista lectura de alumnos, calendario y reservas para `usuario` (marcada como "confirmar endpoint por endpoint"), mientras la UI (`lib/permisos.ts`) oculta `asistencia`, `mantenedor_ingresos`, `mantenedor_registros`, `responsables`, `bitacora`, `reportes`, `monitoreo`, `correo` y `parametros` para `usuario`.
3. **Autorización por acción/propiedad faltante:** en `PATCH /api/tickets/[id]`, las acciones `aceptar_observacion`, `reenviar`, `escalar`, `cerrar` y `cancelar` no validan rol ni dueño del ticket (P4); en `POST /api/tickets`, cualquier `usuario` puede emitir comunicados autoaprobados y difundirlos a calendarios (P12).

---

## 2. Matriz Propuesta por Ruta y Método

Leyenda de roles: `pub` = público (sin sesión), `usr` = `usuario`, `dig` = `digitador`, `adm` = `administrador`, `todos` = `usr, dig, adm`.

### 2.1 Autenticación y Diagnóstico

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/auth/login` | `POST` | `pub` (con rate limit IP + cuenta) | `pub` (con rate limit IP + cuenta) | Alineado. |
| `/api/auth/logout` | `POST` | `pub` | `pub` | Alineado. |
| `/api/auth/status` | `GET` | `pub` (`200 authenticated:false` sin sesión) | `pub` (`200 authenticated:false` sin sesión) | Alineado. |
| `/api/auth/register` | `POST` | `adm` (stub 201 sin persistir) | Retirar o `adm` solo si se implementa (D2) | `SECURITY.md` no contempla registro público. |
| `/api/debug/env` | `GET` | `adm` (solo flags booleanos) | Retirar en prod o mantener `adm` estricto | `SECURITY.md` sugiere retirar o restringir a `adm`. |

### 2.2 Usuarios, Roles, Parámetros, Auditoría y Correo

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/usuarios` | `GET`, `POST` | `adm` | `adm` | Alineado con `SECURITY.md` y UI. |
| `/api/usuarios/[id]` | `PUT`, `DELETE` | `adm` | `adm` | Alineado con `SECURITY.md` y UI. |
| `/api/roles-permisos` | `GET` | `todos` (acotado al propio rol si no es `adm`) | `todos` (acotado al propio rol si no es `adm`) | Alineado; UI necesita leer permisos propios. |
| `/api/roles-permisos` | `PUT` | `adm` | `adm` | Alineado con UI (`LOCKED_ADMIN_MODULES`). |
| `/api/parametros` | `GET` | `todos` (expone correo destino, P18) | `adm` (o subset público sin correo/secretos para `dig`/`usr`) | **Dif. UI:** `parametros` es `ver:false` para `usr` y `dig`. |
| `/api/parametros` | `PUT` | `adm` | `adm` | Alineado con `SECURITY.md` y UI. |
| `/api/auditoria` | `GET` | `dig, adm` | `dig, adm` (evaluar solo `adm`) | Alineado con `SECURITY.md` (`dig, adm`). |
| `/api/correo-estado` | `GET` | `todos` (expone correo destino, P18) | `dig, adm` (o solo `adm`) | **Dif. UI:** `correo` es `ver:false` para `usr`. |
| `/api/correo-estado` | `PUT`, `POST` | `adm` | `adm` | Alineado con UI (`editar:false` para `dig`/`usr`). |
| `/api/correos-recibidos` | `GET` | `todos` (P13) | `dig, adm` (o solo `adm`) | **Dif. UI:** `correo` es `ver:false` para `usr`. |
| `/api/correos-recibidos` | `PATCH`, `DELETE` | `adm` | `adm` | Alineado con UI. |

### 2.3 Alumnos, Asistencia, Ingresos y Registros (PII — Decisión clave sobre `usuario`)

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/alumnos` | `GET` | `todos` (P5) | `dig, adm` *(confirmar si `usr` necesita acceso)* | **Dif. `SECURITY.md` vs UI:** `SECURITY.md` permite `usr` (por confirmar); UI oculta `asistencia` y `mantenedor_registros` a `usr`. |
| `/api/alumnos/[rut]` | `GET` | `todos` (P5) | `dig, adm` | Misma divergencia P5 (`SECURITY.md` vs UI). |
| `/api/alumnos/[rut]` | `PUT` | `dig, adm` | `dig, adm` | Alineado. |
| `/api/alumnos/validate-rut` | `POST` | `todos` (retorna ficha alumno, P5) | `dig, adm` | Misma divergencia P5. |
| `/api/asistencia` | `GET` | `todos` (P14) | `dig, adm` | **Dif. UI:** `asistencia` es `ver:false` para `usr`. |
| `/api/asistencia` | `POST` | `dig, adm` | `dig, adm` | Alineado con `SECURITY.md` y UI. |
| `/api/asistentes` | `GET` | `todos` (P5) | `dig, adm` (para `usr` usar solo agregados de cupos sin PII) | **Dif. UI:** `usr` ve `cupos`/`salas_en_vivo`, no PII de asistentes. |
| `/api/asistentes` | `POST` | `dig, adm` | `dig, adm` | Alineado con `SECURITY.md` y UI. |
| `/api/asistentes/[id]` | `PUT`, `DELETE` | `dig, adm` | `dig, adm` | Alineado con `SECURITY.md` y UI. |
| `/api/ingresos` | `GET` | `todos` (P5) | `dig, adm` | **Dif. UI:** `mantenedor_ingresos` es `ver:false` para `usr`. |
| `/api/registros` | `GET` | `todos` (P5) | `dig, adm` | **Dif. UI:** `mantenedor_registros` es `ver:false` para `usr`. |
| `/api/registros/[rut]/historial` | `GET` | `todos` (P5) | `dig, adm` | **Dif. UI:** `mantenedor_registros` es `ver:false` para `usr`. |

### 2.4 Espacios, Días Especiales, Reservas y Calendarios

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/espacios` | `GET` | `todos` | `todos` (catálogo público interno sin PII) | UI: `espacios` es `ver:false` para `usr`, pero `reservas`/`calendario` listan espacios. |
| `/api/espacios` | `POST` | `adm` | `adm` | Alineado (UI da `editar:true` a `dig` en `espacios`, pero API exige `adm`). |
| `/api/espacios/[id]` | `PUT`, `DELETE` | `adm` | `adm` | **Dif. UI:** `lib/permisos.ts` marca `espacios` `editar:true` para `dig`, pero API bloquea con 403. |
| `/api/espacios/tipos` | `GET` | `todos` | `todos` | Catálogo de tipos. |
| `/api/espacios/tipos` | `POST` | `adm` | `adm` | Alineado. |
| `/api/espacios/tipos/[id]` | `PATCH`, `DELETE` | `adm` | `adm` | Alineado. |
| `/api/dias-especiales` | `GET` | `todos` | `todos` | Necesario para calendario. |
| `/api/dias-especiales` | `POST` | `adm` | `adm` | Alineado con `parametros`. |
| `/api/dias-especiales/[id]` | `PUT`, `DELETE` | `adm` | `adm` | Alineado con `parametros`. |
| `/api/reservas-espacios` | `GET` | `todos` (devuelve RUT y notas, P15) | `todos`, pero **ocultar RUT y notas internas para `usr`** | **Dif. `SECURITY.md`/UI:** `usr` ve `reservas`, pero no debería recibir PII (`rut`) ni notas operativas. |
| `/api/reservas-espacios` | `POST` | `dig, adm` | `dig, adm` | Alineado con UI (`reservas` `editar:false` para `usr`). |
| `/api/reservas-espacios/[id]` | `PUT`, `PATCH`, `DELETE` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/tipos-uso-reserva` | `GET` | `todos` | `todos` | Catálogo de tipos de uso. |
| `/api/tipos-uso-reserva` | `POST` | `dig, adm` | `dig, adm` | Alineado. |
| `/api/reservas` | `GET`, `POST` | `todos` (stub legacy, D2) | Retirar o restringir `POST` a `dig, adm` | Endpoint legacy sin persistencia. |
| `/api/calendario` | `GET` | `todos` | `todos` (sin PII sensible) | Alineado con `SECURITY.md` y UI (`calendario` `ver:true` para `usr`). |
| `/api/calendario` | `POST` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/calendario/[id]` | `PUT`, `DELETE` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/calendario/organizar` | `POST` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/calendario-modular` | `GET` | `todos` (P17) | `dig, adm` (o filtrar módulos internos para `usr`) | **Dif. UI:** `calendario_personal`/`inventario`/`mantenimiento` son `ver:false` para `usr`. |
| `/api/calendario-modular` | `POST`, `PUT`, `DELETE` | `dig, adm` | `dig, adm` | Alineado con UI. |

### 2.5 Personal, Turnos Laborales, Bitácora, Inventario y Mantenimiento

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/responsables` | `GET` | `todos` (devuelve RUT, teléfono, correo, P6) | `dig, adm` | **Dif. UI:** `responsables` es `ver:false` para `usr`. |
| `/api/responsables` | `POST`, `PUT` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/responsables` | `DELETE` | `adm` | `adm` | Más estricto que UI (`dig` tiene `editar:true`). |
| `/api/turnos-laborales` | `GET` | `todos` (P17) | `dig, adm` | **Dif. UI:** `turnos_laborales` es `ver:false` para `usr`. |
| `/api/turnos-laborales` | `POST` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/turnos-laborales/[id]` | `PUT`, `PATCH`, `DELETE` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/bitacora` | `GET` | `todos` (P17) | `dig, adm` | **Dif. UI:** `bitacora` es `ver:false` para `usr`. |
| `/api/bitacora` | `POST` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/bitacora/[id]` | `PUT` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/inventario` | `GET` | `todos` (P17) | `dig, adm` | **Dif. UI:** `inventario*` es `ver:false` para `usr`. |
| `/api/inventario` | `POST`, `PUT` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/inventario` | `DELETE` | `adm` | `adm` | Más estricto que UI. |
| `/api/inventario/config` | `GET` | `todos` (P17) | `dig, adm` | **Dif. UI:** `inventario` es `ver:false` para `usr`. |
| `/api/inventario/config` | `POST`, `PUT` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/mantenimiento` | `GET` | `todos` (P17) | `dig, adm` | **Dif. UI:** `mantenimiento` es `ver:false` para `usr`. |
| `/api/mantenimiento` | `POST`, `PUT` | `dig, adm` | `dig, adm` | Alineado con UI. |
| `/api/mantenimiento` | `DELETE` | `adm` | `adm` | Más estricto que UI. |

### 2.6 Tickets (P4, P11, P12)

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/tickets` | `GET` | `todos` sin filtro (P11) | `dig, adm`: todos; `usr`: solo propios o áreas permitidas en UI (`inventario`, `profesores`, `comunicados`, `objetos_perdidos`) | **Dif. UI:** `tickets_general`, `aseo`, `seguridad`, `mantenimiento`, `administrativo` son `ver:false` para `usr`. |
| `/api/tickets` | `POST` | `todos`; acepta solicitante del cliente y permite a `usr` difundir comunicados autoaprobados (P12) | Forzar `solicitante = sessionUser.usuario`; `difundir_calendarios` / autoaprobación solo `dig, adm` | **Dif. UI:** `tickets_*` tiene `editar:false` para `usr` en `DEFAULT_MATRIX`. Confirmar si `usr` puede crear tickets. |
| `/api/tickets/[id]` | `PATCH` | `aprobar/observar/rechazar/entregar/devolver/derivar`: `dig, adm` (devuelve 400 en vez de 403). `aceptar_observacion/reenviar/escalar/cerrar/cancelar`: `todos` sin dueño ni estado (P4) | Devolver **403** por rol insuficiente; restringir acciones de gestión a `dig, adm`; restringir acciones de solicitante al dueño del ticket (`solicitante === sessionUser.usuario`) y validar máquina de estados | **Crítico/Alto (P4):** actualmente `usr` puede cerrar/cancelar/escalar tickets ajenos. |

### 2.7 Dashboards, Monitoreo y Reportes

| Ruta | Método | Hoy (código) | Propuesto | Diferencias con `docs/SECURITY.md` / UI |
|---|---|---|---|---|
| `/api/actividad-hoy` | `GET` | `todos` | `todos` (verificar que no exponga PII) | Alineado con UI (`actividad_hoy` `ver:true` para `usr`). |
| `/api/dashboard-stats` | `GET` | `todos` | `todos` (agregados/KPIs sin PII) | Alineado con UI (`dashboard_general`/`kpis` `ver:true` para `usr`). |
| `/api/monitoreo-diario` | `GET` | `todos` (P17) | `dig, adm` | **Dif. UI:** `monitoreo` es `ver:false` para `usr`. |
| `/api/reportes` | `GET` | `todos` (P5) | `dig, adm` | **Dif. UI:** `reportes` es `ver:false` para `usr`. |

---

## 3. Decisiones Pendientes de Aprobación Humana (Bloquean Tramo 2)

1. **Rol `usuario` sobre PII de alumnos (P5, P14):** ¿El rol `usuario` debe poder consultar fichas de alumnos (`/api/alumnos`, `/api/registros`, `/api/ingresos`, `/api/asistencia`, `/api/reportes`) o solo vistas agregadas de cupos/salas/calendario?
2. **Rol `usuario` sobre tickets (P4, P11, P12):** ¿Puede `usuario` crear tickets o solo consultarlos? Si crea tickets, ¿qué acciones sobre sus propios tickets (`cancelar`, `reenviar`, `aceptar_observacion`) están permitidas?
3. **Rol `usuario` sobre reservas (P15):** ¿Se confirma que `GET /api/reservas-espacios` debe redactar/omitir `rut` y notas internas para `usuario`?
4. **Endpoints stub legacy (D2):** ¿Se retiran `/api/auth/register` y `/api/reservas`?

## 4. Registro de Aprobación

| Rol | Nombre | Fecha | Estado |
|---|---|---|---|
| Responsable del proyecto | | | PENDIENTE |
| Responsable de seguridad | | | PENDIENTE |
