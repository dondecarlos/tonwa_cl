'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { generarPdfInstitucional } from '@/lib/pdf-report';

interface ReporteRow {
  id: string;
  fecha: string;
  bloque: string;
  espacio: string;
  alumno_o_solicitante: string;
  rut: string;
  estado: string;
  origen: 'asistencia' | 'reserva_espacio' | string;
}

interface ReporteSummary {
  totalRegistros: number;
  totalAsistencias: number;
  totalReservas: number;
  diasConActividad: number;
  promedioDiario: number;
}

interface AuditoriaRow {
  id: number | string;
  fecha: string;
  usuario: string;
  rol: string;
  accion: string;
  entidad: string;
  detalle: string;
}

type ReporteTipo = 'clase' | 'semanal' | 'mensual' | 'rango';
type ReporteSortKey = 'fecha' | 'bloque' | 'espacio' | 'alumno_o_solicitante' | 'rut' | 'estado' | 'origen';
type AuditSortKey = 'fecha' | 'usuario' | 'rol' | 'accion' | 'entidad';

function getTodayYMD(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function ReportesPanel() {
  const [activeTab, setActiveTab] = useState<'reportes' | 'auditoria'>('reportes');

  // Reportes state
  const [tipo, setTipo] = useState<ReporteTipo>('semanal');
  const [fechaInicio, setFechaInicio] = useState(getTodayYMD);
  const [fechaFin, setFechaFin] = useState(getTodayYMD);
  const [rows, setRows] = useState<ReporteRow[]>([]);
  const [summary, setSummary] = useState<ReporteSummary | null>(null);
  const [loadingRep, setLoadingRep] = useState(true);
  const [repError, setRepError] = useState<string | null>(null);
  const [repSortKey, setRepSortKey] = useState<ReporteSortKey>('fecha');
  const [repSortDir, setRepSortDir] = useState<'asc' | 'desc'>('desc');

  // Auditoria state
  const [auditRows, setAuditRows] = useState<AuditoriaRow[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditSortKey, setAuditSortKey] = useState<AuditSortKey>('fecha');
  const [auditSortDir, setAuditSortDir] = useState<'asc' | 'desc'>('desc');
  const [exportingPdf, setExportingPdf] = useState(false);

  const cargarReportes = useCallback(async () => {
    setLoadingRep(true);
    setRepError(null);
    try {
      const params = new URLSearchParams({ tipo });
      if (tipo === 'rango') {
        params.set('desde', fechaInicio);
        params.set('hasta', fechaFin);
      } else if (tipo === 'clase') {
        params.set('desde', fechaInicio);
        params.set('hasta', fechaInicio);
      }
      const res = await fetch(`/api/reportes?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'No se pudo cargar el reporte');
      }
      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : data.rows ?? data.registros ?? data.reportes ?? data.items ?? [];
      setRows(
        rawList.map((r: Record<string, unknown>, idx: number) => ({
          id: `${r.fecha ?? ''}-${r.bloque ?? ''}-${r.rut ?? ''}-${idx}`,
          fecha: String(r.fecha ?? ''),
          bloque: String(r.bloque ?? r.turno ?? '—'),
          espacio: String(r.espacio ?? 'Sala de Máquinas'),
          alumno_o_solicitante: String(r.alumno_o_solicitante ?? r.nombre ?? r.alumno ?? '—'),
          rut: String(r.rut ?? '—'),
          estado: String(r.estado ?? 'presente'),
          origen: String(r.origen ?? 'asistencia'),
        }))
      );
      setSummary(data.summary ?? null);
    } catch (err) {
      setRepError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setLoadingRep(false);
    }
  }, [tipo, fechaInicio, fechaFin]);

  const cargarAuditoria = useCallback(async () => {
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const res = await fetch('/api/auditoria', { cache: 'no-store' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'No se pudo cargar la auditoría');
      }
      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : data.registros ?? data.eventos ?? data.auditoria ?? data.items ?? [];
      setAuditRows(
        rawList.map((a: Record<string, unknown>, idx: number) => ({
          id: (a.id as number | string) ?? idx,
          fecha: String(a.created_at ?? a.fecha ?? a.createdAt ?? a.timestamp ?? ''),
          usuario: String(a.usuario ?? a.actor ?? 'sistema'),
          rol: String(a.rol ?? '—'),
          accion: String(a.accion ?? a.action ?? ''),
          entidad: String(a.entidad ?? a.entity ?? '—'),
          detalle: String(a.detalle ?? a.detail ?? ''),
        }))
      );
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'reportes') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Load the data for the selected tab from the API.
      cargarReportes();
    } else {
      cargarAuditoria();
    }
  }, [activeTab, cargarReportes, cargarAuditoria]);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const cmp = String(a[repSortKey]).localeCompare(String(b[repSortKey]));
      return repSortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, repSortKey, repSortDir]);

  const sortedAudit = useMemo(() => {
    return [...auditRows].sort((a, b) => {
      const cmp = String(a[auditSortKey]).localeCompare(String(b[auditSortKey]));
      return auditSortDir === 'asc' ? cmp : -cmp;
    });
  }, [auditRows, auditSortKey, auditSortDir]);

  const toggleRepSort = (key: ReporteSortKey) => {
    if (repSortKey === key) setRepSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setRepSortKey(key);
      setRepSortDir('asc');
    }
  };

  const toggleAuditSort = (key: AuditSortKey) => {
    if (auditSortKey === key) setAuditSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setAuditSortKey(key);
      setAuditSortDir('asc');
    }
  };

  const handleExportExcel = () => {
    const headers = ['Fecha', 'Bloque', 'Espacio', 'Alumno / Solicitante', 'RUT', 'Estado', 'Origen'];
    const escapeCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csvLines = [
      headers.map(escapeCell).join(';'),
      ...sortedRows.map((r) =>
        [r.fecha, r.bloque, r.espacio, r.alumno_o_solicitante, r.rut, r.estado, r.origen]
          .map(escapeCell)
          .join(';')
      ),
    ];
    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-asistencia-${tipo}-${getTodayYMD()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = async () => {
    setExportingPdf(true);
    try {
      const today = getTodayYMD();

      if (activeTab === 'reportes') {
        const periodoLabel =
          tipo === 'clase'
            ? `Día / Clase (${fechaInicio})`
            : tipo === 'semanal'
              ? 'Semanal (últimos 7 días)'
              : tipo === 'mensual'
                ? 'Mensual (últimos 30 días)'
                : `Rango (${fechaInicio} a ${fechaFin})`;

        const totalRegistros = summary?.totalRegistros ?? sortedRows.length;
        const totalAsistencias =
          summary?.totalAsistencias ??
          sortedRows.filter((r) => r.origen !== 'reserva_espacio').length;
        const totalReservas =
          summary?.totalReservas ??
          sortedRows.filter((r) => r.origen === 'reserva_espacio').length;
        const promedioDiario = summary?.promedioDiario ?? 0;

        await generarPdfInstitucional({
          titulo: 'Reporte de Asistencia y Reservas',
          subtitulo: 'Registro consolidado de asistencias en sala y reservas de espacios deportivos',
          periodo: periodoLabel,
          filtros: `Tipo: ${tipo} · Orden: ${repSortKey} (${repSortDir})`,
          resumen: [
            { label: 'Total Registros', value: totalRegistros },
            { label: 'Asistencias Sala', value: totalAsistencias },
            { label: 'Reservas Espacios', value: totalReservas },
            { label: 'Promedio Diario', value: promedioDiario },
          ],
          columnas: [
            { header: 'Fecha', align: 'center', width: 26 },
            { header: 'Bloque', align: 'center', width: 28 },
            { header: 'Espacio', align: 'left' },
            { header: 'Alumno / Solicitante', align: 'left' },
            { header: 'RUT', align: 'center', width: 28 },
            { header: 'Estado', align: 'center', width: 26 },
            { header: 'Origen', align: 'center', width: 26 },
          ],
          filas: sortedRows.map((r) => [
            r.fecha,
            r.bloque,
            r.espacio,
            r.alumno_o_solicitante,
            r.rut,
            r.estado.toUpperCase(),
            r.origen === 'reserva_espacio' ? 'Reserva' : 'Asistencia',
          ]),
          nombreArchivo: `reporte_asistencia_${tipo}_${today}.pdf`,
        });
      } else {
        const usuariosUnicos = new Set(sortedAudit.map((a) => a.usuario)).size;
        const entidadesUnicas = new Set(sortedAudit.map((a) => a.entidad)).size;

        await generarPdfInstitucional({
          titulo: 'Registro de Trazabilidad y Auditoría',
          subtitulo: 'Bitácora oficial de acciones ejecutadas en la plataforma (quién hizo qué y cuándo)',
          periodo: `Corte al ${today}`,
          filtros: `Orden: ${auditSortKey} (${auditSortDir})`,
          resumen: [
            { label: 'Total Eventos', value: sortedAudit.length },
            { label: 'Usuarios Activos', value: usuariosUnicos },
            { label: 'Entidades Auditadas', value: entidadesUnicas },
          ],
          columnas: [
            { header: 'Fecha / Hora', align: 'center', width: 38 },
            { header: 'Usuario', align: 'left', width: 36 },
            { header: 'Rol', align: 'center', width: 24 },
            { header: 'Acción', align: 'left', width: 38 },
            { header: 'Entidad', align: 'left', width: 32 },
            { header: 'Detalle', align: 'left' },
          ],
          filas: sortedAudit.map((ev) => [
            ev.fecha,
            ev.usuario,
            ev.rol.toUpperCase(),
            ev.accion,
            ev.entidad,
            ev.detalle,
          ]),
          nombreArchivo: `trazabilidad_${today}.pdf`,
        });
      }
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Tabs & Export Actions */}
      <div className="flex items-center justify-between flex-wrap gap-3 print:hidden">
        <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('reportes')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
              activeTab === 'reportes'
                ? 'bg-emerald-600 text-white'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Reportes de Asistencia
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('auditoria')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
              activeTab === 'auditoria'
                ? 'bg-emerald-600 text-white'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Trazabilidad / Auditoría
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'reportes' && (
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={sortedRows.length === 0}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition disabled:opacity-50 cursor-pointer"
            >
              Exportar Excel (.csv)
            </button>
          )}
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={exportingPdf || (activeTab === 'reportes' ? loadingRep : loadingAudit)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition disabled:opacity-50 cursor-pointer"
          >
            {exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}
          </button>
        </div>
      </div>

      {activeTab === 'reportes' ? (
        <>
          {/* Filters */}
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-end gap-3 shadow-xs print:hidden">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Tipo de reporte
              </label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as ReporteTipo)}
                className="px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
              >
                <option value="clase">Día / Clase particular</option>
                <option value="semanal">Semanal (7 días)</option>
                <option value="mensual">Mensual (30 días)</option>
                <option value="rango">Rango de fechas</option>
              </select>
            </div>

            {tipo === 'clase' && (
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>
            )}

            {tipo === 'rango' && (
              <>
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Desde
                  </label>
                  <input
                    type="date"
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Hasta
                  </label>
                  <input
                    type="date"
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={cargarReportes}
              className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 transition cursor-pointer"
            >
              Aplicar filtro
            </button>
          </div>

          {repError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl border bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs sm:text-sm font-medium"
            >
              {repError}
            </div>
          )}

          {/* Summary KPI strip */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-zinc-900 rounded-xl p-3.5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Total Registros
                </div>
                <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-1">
                  {summary.totalRegistros}
                </div>
              </div>
              <div className="bg-white dark:bg-zinc-900 rounded-xl p-3.5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Asistencias Sala
                </div>
                <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                  {summary.totalAsistencias}
                </div>
              </div>
              <div className="bg-white dark:bg-zinc-900 rounded-xl p-3.5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Reservas Espacios
                </div>
                <div className="text-2xl font-semibold text-sky-600 dark:text-sky-400 tabular-nums mt-1">
                  {summary.totalReservas}
                </div>
              </div>
              <div className="bg-white dark:bg-zinc-900 rounded-xl p-3.5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Promedio Diario
                </div>
                <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-1">
                  {summary.promedioDiario}
                </div>
              </div>
            </div>
          )}

          {/* Report Table */}
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight capitalize">
                  Reporte de Asistencia y Reservas ({tipo})
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {sortedRows.length} registros encontrados
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    {(
                      [
                        ['fecha', 'Fecha'],
                        ['bloque', 'Bloque'],
                        ['espacio', 'Espacio'],
                        ['alumno_o_solicitante', 'Alumno / Solicitante'],
                        ['rut', 'RUT'],
                        ['estado', 'Estado'],
                        ['origen', 'Origen'],
                      ] as [ReporteSortKey, string][]
                    ).map(([key, label]) => (
                      <th key={key} className="px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                        <button
                          type="button"
                          onClick={() => toggleRepSort(key)}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                        >
                          <span>{label}</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            {repSortKey === key ? (repSortDir === 'asc' ? '↑' : '↓') : ''}
                          </span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {loadingRep ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                        Cargando reporte...
                      </td>
                    </tr>
                  ) : sortedRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                        No hay registros para el filtro seleccionado.
                      </td>
                    </tr>
                  ) : (
                    sortedRows.map((r) => (
                      <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="px-4 py-3 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {r.fecha}
                        </td>
                        <td className="px-4 py-3 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {r.bloque}
                        </td>
                        <td className="px-4 py-3 text-sm text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          {r.espacio}
                        </td>
                        <td className="px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {r.alumno_o_solicitante}
                        </td>
                        <td className="px-4 py-3 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {r.rut}
                        </td>
                        <td className="px-4 py-3 text-sm whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium uppercase tracking-wider border bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60">
                            {r.estado}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-1 rounded-md font-medium border ${
                              r.origen === 'reserva_espacio'
                                ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            {r.origen === 'reserva_espacio' ? 'Reserva' : 'Asistencia'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Trazabilidad / Auditoria Tab */
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Registro de Trazabilidad y Auditoría
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {sortedAudit.length} eventos registrados · Quién hizo qué y cuándo
              </p>
            </div>
            <button
              type="button"
              onClick={cargarAuditoria}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
            >
              Actualizar
            </button>
          </div>
          {auditError && (
            <div
              role="alert"
              className="mx-5 mt-4 px-4 py-3 rounded-xl border bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-medium"
            >
              {auditError}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  {(
                    [
                      ['fecha', 'Fecha / Hora'],
                      ['usuario', 'Usuario'],
                      ['rol', 'Rol'],
                      ['accion', 'Acción'],
                      ['entidad', 'Entidad'],
                    ] as [AuditSortKey, string][]
                  ).map(([key, label]) => (
                    <th key={key} className="px-5 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                      <button
                        type="button"
                        onClick={() => toggleAuditSort(key)}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                      >
                        <span>{label}</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">
                          {auditSortKey === key ? (auditSortDir === 'asc' ? '↑' : '↓') : ''}
                        </span>
                      </button>
                    </th>
                  ))}
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {loadingAudit ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      Cargando trazabilidad...
                    </td>
                  </tr>
                ) : sortedAudit.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      Sin eventos de auditoría registrados.
                    </td>
                  </tr>
                ) : (
                  sortedAudit.map((ev) => (
                    <tr key={ev.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="px-5 py-3 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {ev.fecha}
                      </td>
                      <td className="px-5 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {ev.usuario}
                      </td>
                      <td className="px-5 py-3 text-xs uppercase text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        {ev.rol}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {ev.accion}
                      </td>
                      <td className="px-5 py-3 text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {ev.entidad}
                      </td>
                      <td className="px-5 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                        {ev.detalle}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
