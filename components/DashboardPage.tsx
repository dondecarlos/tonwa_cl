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
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <header className="bg-white dark:bg-slate-800/50 border-b border-gray-200/50 dark:border-slate-700/50 backdrop-blur-sm shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-4xl">🏋️</span>
              <h1 className="text-4xl font-black text-gray-900 dark:text-white tracking-tight">Sala de Máquinas</h1>
            </div>
            <p className="text-gray-600 dark:text-gray-400 text-sm font-light">Control de acceso en tiempo real • Administración</p>
          </div>
          <button
            onClick={onLogout}
            className="px-6 py-2.5 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white rounded-xl font-semibold transition-all transform hover:scale-105 active:scale-95 shadow-lg shadow-red-500/20 text-sm"
          >
            Salir
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Presentes */}
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/30 dark:to-blue-800/20 rounded-2xl p-7 border border-blue-200/50 dark:border-blue-700/40 shadow-lg shadow-blue-500/10 hover:shadow-xl hover:shadow-blue-500/20 transition-all transform hover:scale-105">
            <div className="flex items-center justify-between mb-3">
              <div className="text-blue-600 dark:text-blue-400 text-xs font-black uppercase tracking-widest">Presentes</div>
              <div className="text-3xl">👥</div>
            </div>
            <div className="text-5xl font-black text-blue-700 dark:text-blue-300 mb-1">{cuposUsados}</div>
            <div className="text-blue-600 dark:text-blue-400 text-xs font-medium">de 25 cupos</div>
            <div className="mt-4 w-full bg-blue-200 dark:bg-blue-700/40 rounded-full h-2">
              <div className="bg-gradient-to-r from-blue-500 to-blue-600 h-2 rounded-full" style={{ width: `${(cuposUsados / 25) * 100}%` }}></div>
            </div>
          </div>

          {/* Cupos */}
          <div className={`rounded-2xl p-7 border shadow-lg transition-all transform hover:scale-105 ${
            lleno
              ? 'bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-900/30 dark:to-orange-800/20 border-red-200/50 dark:border-red-700/40 shadow-red-500/10 hover:shadow-red-500/20'
              : 'bg-gradient-to-br from-emerald-50 to-green-100 dark:from-emerald-900/30 dark:to-green-800/20 border-emerald-200/50 dark:border-emerald-700/40 shadow-emerald-500/10 hover:shadow-emerald-500/20'
          }`}>
            <div className="flex items-center justify-between mb-3">
              <div className={`text-xs font-black uppercase tracking-widest ${lleno ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {lleno ? '🚫 LLENO' : 'Cupos Libres'}
              </div>
              <div className="text-3xl">{lleno ? '⚠️' : '✅'}</div>
            </div>
            <div className={`text-5xl font-black mb-1 ${lleno ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
              {cuposDisponibles}
            </div>
            <div className={`text-xs font-medium ${lleno ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {lleno ? 'Espera a que se liberen' : 'disponibles ahora'}
            </div>
          </div>

          {/* Turno */}
          <div className="bg-gradient-to-br from-purple-50 to-pink-100 dark:from-purple-900/30 dark:to-pink-800/20 rounded-2xl p-7 border border-purple-200/50 dark:border-purple-700/40 shadow-lg shadow-purple-500/10 hover:shadow-xl hover:shadow-purple-500/20 transition-all transform hover:scale-105">
            <div className="flex items-center justify-between mb-3">
              <div className="text-purple-600 dark:text-purple-400 text-xs font-black uppercase tracking-widest">Turno Actual</div>
              <div className="text-3xl">⏰</div>
            </div>
            <div className="text-5xl font-black text-purple-700 dark:text-purple-300 mb-2">07:00</div>
            <div className="text-purple-600 dark:text-purple-400 text-xs font-medium">hasta las 08:00 (60 min)</div>
            <div className="mt-4 inline-block px-3 py-1 bg-purple-200 dark:bg-purple-700/50 text-purple-700 dark:text-purple-300 text-xs font-semibold rounded-full">
              En progreso
            </div>
          </div>
        </div>

        {/* Formulario de registro */}
        {!lleno && (
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Registrar Alumno Nuevo</h2>
            <form onSubmit={handleRegistrar} className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <input
                type="text"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                placeholder="RUT (ej: 12345678-9)"
                className="px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
              />
              <input
                type="text"
                value={nuevoDatos.nombre}
                onChange={(e) => setNuevoDatos({ ...nuevoDatos, nombre: e.target.value })}
                placeholder="Nombre y Apellido"
                className="px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
              />
              <input
                type="number"
                value={nuevoDatos.edad}
                onChange={(e) => setNuevoDatos({ ...nuevoDatos, edad: e.target.value })}
                placeholder="Edad"
                min="18"
                max="99"
                className="px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
              />
              <select
                value={nuevoDatos.turno}
                onChange={(e) => setNuevoDatos({ ...nuevoDatos, turno: e.target.value })}
                className="px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
              >
                <option>07:00</option>
                <option>08:00</option>
                <option>09:00</option>
                <option>10:00</option>
                <option>14:00</option>
                <option>15:00</option>
              </select>
              <button
                type="submit"
                className="bg-green-600 hover:bg-green-500 text-white font-semibold py-2 rounded-lg transition text-sm col-span-1"
              >
                Registrar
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
        <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-gray-200/50 dark:border-slate-700/50 overflow-hidden shadow-xl">
          <div className="px-7 py-6 border-b border-gray-200/50 dark:border-slate-700/50 bg-gradient-to-r from-gray-50 to-transparent dark:from-slate-700/50 dark:to-transparent">
            <h2 className="text-xl font-black text-gray-900 dark:text-white tracking-tight">Alumnos Presentes en Sala</h2>
            <p className="text-gray-600 dark:text-gray-400 text-sm mt-1 font-light">{alumnos.length} alumnos registrados en este turno</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gradient-to-r from-gray-100 to-gray-50 dark:from-slate-700/50 dark:to-slate-800/30">
                <tr>
                  <th className="px-7 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider">RUT</th>
                  <th className="px-7 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider">Nombre</th>
                  <th className="px-7 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider">Edad</th>
                  <th className="px-7 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider">Entrada</th>
                  <th className="px-7 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider">Estado</th>
                  <th className="px-7 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-300 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700/50">
                {alumnos.map((alumno, idx) => (
                  <tr key={alumno.id} className="hover:bg-gradient-to-r hover:from-blue-50 hover:to-transparent dark:hover:from-blue-900/10 dark:hover:to-transparent transition-colors">
                    <td className="px-7 py-5 text-sm font-mono font-semibold text-gray-900 dark:text-white bg-gray-50 dark:bg-slate-700/30">{alumno.rut}</td>
                    <td className="px-7 py-5 text-sm font-semibold text-gray-900 dark:text-white">{alumno.nombre}</td>
                    <td className="px-7 py-5 text-sm text-gray-600 dark:text-gray-400 font-medium">{alumno.edad} años</td>
                    <td className="px-7 py-5 text-sm text-gray-600 dark:text-gray-400 font-medium">{alumno.entrada}</td>
                    <td className="px-7 py-5 text-sm">
                      <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-green-100 to-emerald-100 dark:from-green-900/30 dark:to-emerald-900/30 text-green-700 dark:text-green-300 rounded-full text-xs font-black uppercase tracking-wider border border-green-200 dark:border-green-700/40">
                        <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                        {alumno.estado}
                      </span>
                    </td>
                    <td className="px-7 py-5 text-sm space-x-3">
                      <button
                        onClick={() => handleEditar(alumno.id)}
                        className="px-3 py-1.5 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/40 font-semibold text-xs transition-all transform hover:scale-105 active:scale-95"
                      >
                        ✏️ Editar
                      </button>
                      <button
                        onClick={() => handleEliminar(alumno.id)}
                        className="px-3 py-1.5 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/40 font-semibold text-xs transition-all transform hover:scale-105 active:scale-95"
                      >
                        🗑️ Eliminar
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
