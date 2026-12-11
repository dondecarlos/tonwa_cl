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
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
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
    } catch (err: any) {
      setError(err.message);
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
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) return <div className="p-6 text-center">Cargando asistencia...</div>;

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Control de Asistencia</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">Gestionar entradas y salidas</p>
        </div>
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          + Ingreso Rápido (F2)
        </Button>
      </div>

      {error && (
        <div className="bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 p-3 rounded">
          {error}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-blue-50 dark:bg-blue-950 p-4 rounded-lg">
            <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">{stats.total_registros}</div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Total registros</div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-950 p-4 rounded-lg">
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">{stats.personas_activas}</div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Personas activas</div>
          </div>
          <div className="bg-purple-50 dark:bg-purple-950 p-4 rounded-lg">
            <div className="text-3xl font-bold text-purple-600 dark:text-purple-400">{stats.espacios_ocupados}</div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Espacios ocupados</div>
          </div>
        </div>
      )}

      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-100 dark:bg-gray-800">
            <tr>
              <th className="px-4 py-2 text-left">Espacio</th>
              <th className="px-4 py-2 text-left">Persona</th>
              <th className="px-4 py-2 text-left">RUT</th>
              <th className="px-4 py-2 text-left">Entrada</th>
              <th className="px-4 py-2 text-left">Salida</th>
              <th className="px-4 py-2 text-center">Acción</th>
            </tr>
          </thead>
          <tbody>
            {registros.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-gray-500">
                  No hay registros
                </td>
              </tr>
            ) : (
              registros.map((r) => (
                <tr key={r.id} className="border-t hover:bg-gray-50 dark:hover:bg-gray-800">
                  <td className="px-4 py-2 font-medium">{r.espacio_id}</td>
                  <td className="px-4 py-2">{r.persona_nombre}</td>
                  <td className="px-4 py-2 text-gray-600 dark:text-gray-400">{r.rut}</td>
                  <td className="px-4 py-2 text-xs">
                    {new Date(r.hora_entrada).toLocaleTimeString('es-CL', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {r.hora_salida
                      ? new Date(r.hora_salida).toLocaleTimeString('es-CL', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </td>
                  <td className="px-4 py-2 text-center">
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
