# Base de datos

Motor: Cloudflare D1 (SQLite), base `tonwa-gym-db`, binding `DB`. Esquema en `lib/schema.ts`; migraciones SQL en `migrations/0001`–`0009`.

## 1. Tablas

### Núcleo pedido

| Tabla | Propósito | Columnas clave |
|---|---|---|
| `usuarios` | Cuentas con acceso al sistema | `usuario` (único), `nombre`, `password_hash`, `rol`, `activo` |
| `alumnos` | Personas que usan la sala | `rut` (único), `nombre`, `edad`, `estado` |
| `turnos` | Franja horaria con cupo | `fecha`, `horaInicio`, `horaFin`, `capacidadMax` (25), `capacidadActual`, `estado` (`abierto`, `lleno`, `cerrado`) |
| `asistencias` | Alumno presente en un turno | `alumnoId` -> alumnos, `turnoId` -> turnos, `estado`, `entrada`, `salida` |
| `auditoria` | Registro de acciones de usuarios | `usuario`, `rol`, `accion`, `entidad`, `detalle`, `created_at` |

### Otras tablas existentes

| Tabla | Propósito |
|---|---|
| `parametros` | Configuración clave/valor (`clave` única) |
| `dias_especiales` | Feriados, mantenimiento, cierres por fecha y jornada |
| `espacios` | Gimnasio, sala de máquinas, cancha, etc. |
| `profesores_horarios` | Clases semanales por espacio |
| `reservas_espacios` | Reservas de espacio por fecha y hora |
| `centros_costo`, `disciplinas` | Catálogos del Plan Maestro |
| `turnos_laborales`, `pendientes_turno` | Entrega y recepción de turno del personal |
| `bitacora_incidentes` | Incidentes y cierres sin novedades |

### Relaciones

```
alumnos 1──N asistencias N──1 turnos
espacios 1──N profesores_horarios
espacios 1──N reservas_espacios
espacios 1──N pendientes_turno N──1 turnos_laborales
espacios 1──N bitacora_incidentes
```

`auditoria.usuario` guarda el nombre de usuario como texto, sin clave foránea: el registro sobrevive aunque se elimine la cuenta, y además el administrador de entorno no existe en la tabla `usuarios`.

## 2. Índices

### Existentes **[Implementado]**

| Índice | Tabla(columnas) | Migración |
|---|---|---|
| `idx_alumnos_rut` | alumnos(rut) | 0001 |
| `idx_turnos_fecha` | turnos(fecha) | 0001 |
| `idx_asistencias_alumno` | asistencias(alumnoId) | 0001 |
| `idx_asistencias_turno` | asistencias(turnoId) | 0001 |
| `idx_asistencias_fecha` | asistencias(entrada) | 0001 |
| `idx_usuarios_usuario` | usuarios(usuario) | 0002 |
| `idx_auditoria_created_at` | auditoria(created_at) | 0006 |
| `idx_reservas_espacios_espacio_fecha`, `idx_profesores_horarios_espacio_dia`, `idx_dias_especiales_fecha`, `idx_parametros_clave` | varias | 0003–0006 |
| `idx_turnos_laborales_fecha_estado`, `idx_pendientes_turno_turno_estado`, `idx_bitacora_incidentes_fecha_estado` | varias | 0009 |

Nota: `usuarios(usuario)`, `alumnos(rut)`, `parametros(clave)` ya tienen índice implícito por la restricción `UNIQUE`; los índices explícitos son redundantes y se pueden retirar sin pérdida.

### Críticos solicitados que faltan **[Objetivo]**

| Índice | Motivo |
|---|---|
| `asistencias(turnoId, alumnoId)` UNIQUE | Evita doble registro del mismo alumno en un turno y acelera "quién asistió". Reemplaza a `idx_asistencias_turno` |
| `auditoria(usuario, created_at)` | Consultas "qué hizo X entre dos fechas". Hoy solo hay índice por fecha |

Migración propuesta (`0010_indices_criticos.sql`):

```sql
-- Verificar antes que no existan duplicados:
-- SELECT turnoId, alumnoId, COUNT(*) FROM asistencias GROUP BY 1,2 HAVING COUNT(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS ux_asistencias_turno_alumno ON asistencias(turnoId, alumnoId);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuario_fecha ON auditoria(usuario, created_at);
```

Atención: el nombre de columna del pedido era `timestamp`; en el esquema real es `created_at`.

## 3. Proyección de crecimiento

Supuestos (a validar con datos reales): 150 asistencias/día, 6 días/semana, 1 fila de auditoría por escritura (~300/día), ~200 bytes por fila.

| Tabla | Filas/año | Tamaño/año aprox. |
|---|---|---|
| `asistencias` | ~47.000 | ~10 MB |
| `auditoria` | ~94.000 | ~25 MB |
| `turnos` | ~1.900 | < 1 MB |
| `alumnos` | +500 | < 1 MB |
| Resto | despreciable | < 2 MB |
| **Total** | | **~40 MB/año** |

Conclusión: a 5 años, ~200 MB, muy por debajo de los límites de D1. El primer cuello de botella es la consulta de informes sin filtro de fecha, no el almacenamiento. Política sugerida: archivar `auditoria` con más de 24 meses a un export CSV en R2.

## 4. Migraciones

- Archivos numerados e inmutables; nunca editar una migración ya aplicada, crear la siguiente.
- Aplicar: `npx wrangler d1 migrations apply tonwa-gym-db --remote`.
- Probar antes en local: `--local`.
