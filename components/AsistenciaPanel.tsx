'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import IngresoRapidoModal from './IngresoRapidoModal';
import type { AsistenciaRegistro, AsistenciaStats } from '@/types/asistencia';

export default function AsistenciaPanel() {
  const [registros, setRegistros] = useState<AsistenciaRegistro[]>([]);
  const [stats, setStats] = useState<AsistenciaStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');

  async function cargarDatos() {
    try {
      const res = await fetch('/api/asistencia');
      if (!res.ok) throw new Error('Error cargando datos');
      const { registros: datos, stats: estadisticas } = await res.json();
      setRegistros(datos);
      setStats(estadisticas);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error cargando datos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts the initial API load; state is updated after the response.
    cargarDatos();
  }, []);

  async function handleIngreso(data: { espacio_id: string; persona_nombre: string; rut: string }) {
    try {
      const res = await fetch('/api/asistencia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'entrada', ...data }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Error registrando entrada');
      }
      await cargarDatos();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error registrando entrada');
      throw err;
    }
  }

  async function handleSalida(id: string) {
    try {
      const res = await fetch('/api/asistencia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'salida', id }),
      });
      if (!res.ok) throw new Error('Error registrando salida');
      await cargarDatos();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error registrando salida');
    }
  }

  if (loading) {
    return (
      <div className="p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
        Cargando asistencia...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            Control de Asistencia
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Gestionar entradas y salidas
          </p>
        </div>
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          + Ingreso Rápido (F2)
        </Button>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-xs font-medium">
          {error}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-xl shadow-xs">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Total registros
            </div>
            <div className="mt-1 text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {stats.total_registros}
            </div>
          </div>
          <div className="bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 rounded-xl shadow-xs">
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              Personas activas
            </div>
            <div className="mt-1 text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {stats.personas_activas}
            </div>
          </div>
          <div className="bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 rounded-xl shadow-xs">
            <div className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Espacios ocupados
            </div>
            <div className="mt-1 text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {stats.espacios_ocupados}
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Espacio</th>
              <th className="px-4 py-3 text-left font-medium">Persona</th>
              <th className="px-4 py-3 text-left font-medium">RUT</th>
              <th className="px-4 py-3 text-left font-medium">Entrada</th>
              <th className="px-4 py-3 text-left font-medium">Salida</th>
              <th className="px-4 py-3 text-center font-medium">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {registros.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No hay registros
                </td>
              </tr>
            ) : (
              registros.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors">
                  <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">{r.espacio_id}</td>
                  <td className="px-4 py-3 text-zinc-800 dark:text-zinc-200">{r.persona_nombre}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-500 dark:text-zinc-400">{r.rut}</td>
                  <td className="px-4 py-3 text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                    {new Date(r.hora_entrada).toLocaleTimeString('es-CL', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                    {r.hora_salida
                      ? new Date(r.hora_salida).toLocaleTimeString('es-CL', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {!r.hora_salida && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSalida(r.id)}
                      >
                        Salida
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <IngresoRapidoModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSubmit={handleIngreso} />
    </div>
  );
}
