'use client';

import { useState } from 'react';

interface DashboardPageProps {
  onLogout: () => void;
}

interface Alumno {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  entrada: string;
  estado: 'presente' | 'ausente' | 'retirado';
}

export default function DashboardPage({ onLogout }: DashboardPageProps) {
  const [alumnos, setAlumnos] = useState<Alumno[]>([
    { id: 1, rut: '12.345.678-9', nombre: 'Juan Pérez', edad: 25, entrada: '07:00', estado: 'presente' },
    { id: 2, rut: '14.567.890-K', nombre: 'María García', edad: 23, entrada: '07:05', estado: 'presente' },
    { id: 3, rut: '16.789.012-3', nombre: 'Carlos López', edad: 26, entrada: '07:10', estado: 'presente' },
  ]);

  const [rut, setRut] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [nuevoDatos, setNuevoDatos] = useState({ nombre: '', edad: '', turno: '07:00' });

  const handleRegistrar = async (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: Validar RUT
    // TODO: Registrar en DB
    // TODO: Agregar a lista
    console.log('Registrar:', { rut, ...nuevoDatos });
  };

  const handleEditar = (id: number) => {
    // TODO: Abrir modal para editar
    console.log('Editar:', id);
  };

  const handleEliminar = (id: number) => {
    setAlumnos(alumnos.filter(a => a.id !== id));
  };

  const cuposUsados = alumnos.length;
  const cuposDisponibles = 25 - cuposUsados;
  const lleno = cuposUsados >= 25;

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      {/* Header */}
      <header className="bg-white dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">🏋️ Sala de Máquinas</h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">Control de acceso en tiempo real</p>
          </div>
          <button
            onClick={onLogout}
            className="px-4 py-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/40 transition text-sm font-semibold"
          >
            Salir
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-6 border border-blue-200 dark:border-blue-800">
            <div className="text-blue-600 dark:text-blue-400 text-sm font-semibold uppercase">Presentes</div>
            <div className="text-4xl font-bold text-blue-700 dark:text-blue-300 mt-2">{cuposUsados}</div>
          </div>
          <div className={`rounded-xl p-6 border ${lleno ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800' : 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'}`}>
            <div className={`text-sm font-semibold uppercase ${lleno ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
              {lleno ? '⚠️ Lleno' : 'Cupos Disponibles'}
            </div>
            <div className={`text-4xl font-bold mt-2 ${lleno ? 'text-red-700 dark:text-red-300' : 'text-green-700 dark:text-green-300'}`}>
              {cuposDisponibles}
            </div>
          </div>
          <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-6 border border-purple-200 dark:border-purple-800">
            <div className="text-purple-600 dark:text-purple-400 text-sm font-semibold uppercase">Turno Actual</div>
            <div className="text-4xl font-bold text-purple-700 dark:text-purple-300 mt-2">07:00</div>
            <div className="text-purple-600 dark:text-purple-400 text-xs mt-2">Cierre: 08:00</div>
          </div>
        </div>

        {/* Formulario de registro */}
        {!lleno && (
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Registrar Alumno</h2>
            <form onSubmit={handleRegistrar} className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <input
                type="text"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                placeholder="RUT (ej: 12345678-9)"
                className="px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-500"
              />
              <button
                type="submit"
                className="bg-green-600 hover:bg-green-500 text-white font-semibold py-2 rounded-lg transition"
              >
                Buscar
              </button>
            </form>
          </div>
        )}

        {lleno && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6 text-center">
            <h3 className="text-lg font-semibold text-red-700 dark:text-red-400">🚫 Inscripciones Cerradas</h3>
            <p className="text-red-600 dark:text-red-400 text-sm mt-2">Se alcanzó el máximo de 25 alumnos. Espera a que alguien se retire.</p>
          </div>
        )}

        {/* Tabla de asistencias */}
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-slate-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Alumnos Presentes</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-slate-700">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">RUT</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">Nombre</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">Edad</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">Entrada</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">Estado</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                {alumnos.map((alumno) => (
                  <tr key={alumno.id} className="hover:bg-gray-50 dark:hover:bg-slate-700/50 transition">
                    <td className="px-6 py-4 text-sm font-mono text-gray-900 dark:text-white">{alumno.rut}</td>
                    <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">{alumno.nombre}</td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">{alumno.edad}</td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">{alumno.entrada}</td>
                    <td className="px-6 py-4 text-sm">
                      <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded text-xs font-semibold">
                        {alumno.estado}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm space-x-2">
                      <button
                        onClick={() => handleEditar(alumno.id)}
                        className="text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleEliminar(alumno.id)}
                        className="text-red-600 dark:text-red-400 hover:underline"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
