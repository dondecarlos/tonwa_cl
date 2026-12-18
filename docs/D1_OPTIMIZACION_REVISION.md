# Revisión experta: lecturas D1 en Tonwa Gym

## Motivo

Cloudflare notificó que la cuenta se acercó al límite diario de D1 Free: 95% de `rows_read` (5.000.000) y 86% de `rows_written` (100.000). El dashboard muestra alrededor de 883.150 filas leídas y una base de 1,91 MB. Estos datos justifican investigar las consultas, pero no identifican por sí solos qué endpoint consumió cada fila.

## Cambio previamente publicado

Commit `cb99e68` (`perf(d1): bound dashboard and report reads`), con cambios solo en:

- `app/api/dashboard-stats/route.ts`
- `app/api/reportes/route.ts`

No se añadieron índices ni migraciones.

### Dashboard

Antes, `/api/dashboard-stats` ejecutaba `SELECT *` lógico sobre `alumnos`, `turnos` y `asistencias`, y descartaba en JavaScript la asistencia anterior a las cuatro semanas que muestran los gráficos. `DashboardStatsPanel` vuelve a solicitar el endpoint cada 30 segundos mientras está montado.

Ahora:

- Cuenta alumnos activos mediante `COUNT(*)`, manteniendo la regla anterior `estado !== 'inactivo'`.
- Agrega asistencias por fecha dentro del rango usado por los cuatro bloques semanales.
- Separa turnos con fecha de las asistencias cuya fecha debe salir de `entrada`; así cada rama puede usar índices existentes.
- Calcula ingresos y ocupación actual en SQL y mantiene los mismos campos de respuesta.
- Retira `ensureAsistenciasEspacioColumns` de esta ruta porque la consulta ya no usa esas columnas; antes intentaba dos `ALTER TABLE` y un chequeo de índice en cada solicitud.

### Reportes

Antes, `/api/reportes` cargaba alumnos, turnos y asistencias completos y luego aplicaba `desde`/`hasta` en JavaScript.

Ahora:

- Une alumnos y turnos en SQL y limita las asistencias al rango solicitado.
- Mantiene la precedencia de `turnos.fecha`, el fallback a `asistencias.entrada` cuando el turno falta o su fecha está vacía, etiquetas para alumno/turno inexistente, estado predeterminado, orden estable por ID y la exclusión de asistencias genéricas al filtrar una cancha de vóleibol.
- Evita consultar asistencias cuando el filtro ya excluye todas esas filas.

Las reservas siguen usando `listarReservasEspacios` y se filtran después de cargarlas. No se agregó un índice nuevo porque las escrituras también están cerca del límite y el índice existente es compuesto por espacio y fecha.

### Optimización adicional local: monitoreo diario

Antes, `obtenerMonitoreoDiario` leía todas las filas de `asistencias` y luego conservaba en JavaScript solo las del día solicitado. `MonitoreoPanel` llama este endpoint cada 15 segundos.

La consulta ahora separa dos casos con `UNION ALL`: asistencias cuyo turno pertenece al día (`turnos.fecha`) y asistencias cuya `entrada` cae dentro del rango ISO del día solicitado. Una exclusión por clave primaria evita duplicar filas que cumplen ambos casos. La consulta solo proyecta alumno, turno y estado. Usa índices existentes (`turnos.fecha`, `asistencias.turnoId`, `asistencias.entrada`). También se retiró de esta ruta `ensureAsistenciasEspacioColumns`, que intentaba dos `ALTER TABLE` y un `CREATE INDEX` innecesarios para estos conteos en cada solicitud. No agrega escrituras, índices ni migraciones.

La comprobación sintética de SQLite mantuvo los mismos IDs seleccionados y conteos: con 1.007 filas históricas devolvió las 6 aplicables (99,40% menos filas materializadas por la aplicación). El plan local mostró búsquedas por los tres índices existentes. Esta cifra sintética **no equivale al `rows_read` facturado por D1**. Al cierre de esta revisión, esta optimización adicional todavía no estaba desplegada. El rango se basa en las fechas ISO usadas por `entrada`; cambiar su formato requiere revisar el límite léxico del filtro.

Una revisión independiente de la consulta nueva aprobó la equivalencia para valores ISO normales y confirmó que la ruta mantiene autenticación. Dejó como límite los sufijos no estándar en `entrada`; la fuente declara este campo como timestamp ISO.

### Estado posterior a la revisión

La optimización adicional se publicó en el commit `13ffe90` y está desplegada al 100% (Worker `53823112-7b40-467f-8b6a-56917ade069f`). Tres solicitudes autenticadas a `/api/monitoreo-diario` respondieron HTTP 200 en 772, 777 y 851 ms (mediana 777 ms). Son tiempos de respuesta de extremo a extremo, no una comparación anterior ni una medición del `rows_read` facturado. La comparación en D1 Insights sigue pendiente.

## Auditoría adicional: cierre de asistencias vencidas

El sondeo de `/api/asistentes` corre cada cinco segundos en el panel. D1 Insights de producción para los siete días anteriores atribuyó a su `UPDATE asistencias` 3.934.429 `rows_read` en 7.294 ejecuciones (539 por ejecución) y 360 filas escritas. El plan existente ya usa `idx_turnos_fecha` y `idx_asistencias_turno_espacio`; el desperdicio era repetir el recorrido histórico desde el sondeo, no la ausencia de un índice.

En la versión local, `/api/asistentes` limita el cierre al día actual; `/api/ingresos` lo limita a la fecha pedida y conserva el barrido completo para `fecha=todas`. Para una fecha pasada basta buscar los turnos de ese día; para hoy se aplica además `horaFin <= hora actual`; una fecha futura sale sin ejecutar SQL. Al solicitar una fecha histórica, sus asistencias vencidas se corrigen antes de responder.

Medición de producción del predicado equivalente en consultas `SELECT` de solo lectura (sin ejecutar el `UPDATE`):

| Alcance | `rows_read` | Resultado |
|---|---:|---|
| Todas las fechas vencidas | 581 | 0 filas pendientes en la muestra |
| Solo hoy y turnos ya finalizados | 2 | 0 filas pendientes en la muestra |

El filtro del día leyó 99,7% menos filas en esta medición puntual. `EXPLAIN QUERY PLAN` de D1 mostró `idx_turnos_fecha(fecha=?)` y `idx_asistencias_turno_espacio(turnoId=?)`. La muestra no ejecutó escrituras y no sustituye la comparación de Insights después del despliegue. Esta medición se hizo antes de publicar la versión acotada; todavía no hay datos posteriores al despliegue.

### Registros y paginación

La UI permite 25/50/100 registros por página y usa 50 por defecto; la API también limita el máximo a 100. En los órdenes simples, aplica `LIMIT/OFFSET` antes de consultar métricas de la página. El orden predeterminado por último ingreso debe calcular el ranking entre todos los alumnos; no es correcto aplicar el límite antes de ese orden. La consulta de Insights leyó 12.413 filas por ejecución, pero solo se ejecutó 10 veces en siete días. Una variante de búsqueda indexada por alumno redujo una medición aislada de 13.235 a 12.027 `rows_read` (9,1%); no se adoptó porque el ahorro absoluto era pequeño, el patrón tenía poca frecuencia y las métricas de página exigirían una consulta adicional. El conteo exacto global de visitas sigue leyendo historial completo.

Las cifras de Insights corresponden al código desplegado durante esa ventana. Los conteos remotos actuales fueron 5.421 alumnos, 419 asistencias y 71 turnos; la medición de consultas registró 581/2 lecturas para los filtros históricos/diarios. No se presentan como resultados posteriores al despliegue.

## Evidencia local

- `check-dashboard-query.py`: compara la consulta nueva con la lógica anterior usando 1.008 registros sintéticos; 7 están dentro del período y se devuelven dos grupos por fecha.
- `check-report-query.py`: compara filas y etiquetas con 1.005 registros sintéticos; 4 pertenecen al rango.
- `check-monitoreo-query.py`: compara la selección anterior con la consulta acotada usando 1.007 filas sintéticas; mantiene las 6 filas aplicables y valida los índices locales.
- `EXPLAIN QUERY PLAN` de SQLite muestra `idx_turnos_fecha`, `idx_asistencias_turno`, `idx_asistencias_fecha` y búsquedas por clave primaria.
- ESLint dirigido a las dos rutas: sin problemas.
- Build Worker: `NODE_ENV=production npx vite build --mode production`, salida 0.
- Revisión independiente de solo lectura: PASS para ambas rutas y los casos cubiertos.

Los conteos anteriores son de una base sintética; no representan la base de producción ni predicen el ahorro exacto de Cloudflare.

## Límites y riesgos por evaluar

1. Aún falta una comparación de D1 Insights antes/después del despliegue. El código reduce el rango consultado, pero no se afirma un delta de producción medido.
2. La optimización de reportes presupone los valores `YYYY-MM-DD` que envía el control de fecha de la UI. Conviene validar el comportamiento con parámetros manuales malformados.
3. Confirmar en la versión SQLite de D1 que sus planes reales eligen las mismas ramas e índices que el `EXPLAIN` local.
4. Medir el costo de los registros que siguen dentro del período de cuatro semanas y la frecuencia efectiva de solicitudes concurrentes.
5. Revisar por separado el escaneo de reservas y otras rutas de historial. No forman parte de la optimización adicional local.
6. Wrangler reportó 25 migraciones como pendientes, aunque una consulta de solo lectura encontró las tablas recientes y las columnas consultadas en esta optimización. No se aplicó ninguna migración; revisar el estado de seguimiento de migraciones antes de ejecutar una.
7. En una copia limpia, el workflow existente falla en el typecheck por `LayoutProps` y el lint global presenta 27 errores en archivos no incluidos en este cambio. Las dos rutas modificadas sí pasan ESLint dirigido y el build Worker.

## Preguntas para el revisor

- ¿La forma de acotar `entrada` a `[desde, hasta]` conserva todas las representaciones de fecha que realmente existen en D1?
- ¿El motor de D1 usa los índices como indican los planes locales con los datos y estadísticas actuales?
- ¿Conviene medir un TTL/caché para el dashboard de 30 segundos después de obtener la atribución real de Insights?
- ¿La carga completa de reservas es lo bastante pequeña para dejarla para otro cambio sin índice adicional?
- ¿Cuál es el procedimiento seguro para sincronizar el historial de migraciones con el esquema ya presente en D1?
- ¿El ahorro sintético de transferir solo las filas del día se refleja en Insights tras desplegar la optimización adicional?
