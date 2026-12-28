'use client';

import { useMemo, useState } from 'react';
import { ENDPOINTS_CONSUMIDOS } from './endpoints-data';

const METHOD_BADGE: Record<string, string> = {
  GET: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  POST: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  PUT: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  PATCH: 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
  DELETE: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

export function InventarioEndpointsPanel() {
  const [query, setQuery] = useState('');

  const filtrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ENDPOINTS_CONSUMIDOS;
    return ENDPOINTS_CONSUMIDOS.filter(
      (e) =>
        e.path.toLowerCase().includes(q) ||
        e.consumers.some((c) => c.toLowerCase().includes(q)) ||
        e.methods.some((m) => m.toLowerCase().includes(q)),
    );
  }, [query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Inventario de endpoints
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Rutas de <span className="font-mono text-xs">/api</span> que consume el frontend, con los métodos que expone el backend.
          </p>
        </div>
        <span className="inline-flex self-start sm:self-auto items-center px-2.5 py-1 rounded-md text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
          {filtrados.length} de {ENDPOINTS_CONSUMIDOS.length}
        </span>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar por ruta, método o componente..."
        aria-label="Buscar endpoint"
        className="w-full sm:max-w-md px-3 py-2 rounded-lg text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
      />

      <div className="card-consistent overflow-x-auto">
        <table className="table-consistent">
          <thead>
            <tr>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Ruta</th>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Métodos</th>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Consumido desde</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((e) => (
              <tr key={e.path}>
                <td className="px-5 py-3 text-sm font-mono text-zinc-900 dark:text-zinc-100 whitespace-nowrap">{e.path}</td>
                <td className="px-5 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {e.methods.length === 0 && (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">sin route.ts</span>
                    )}
                    {e.methods.map((m) => (
                      <span
                        key={m}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${METHOD_BADGE[m] ?? ''}`}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-5 py-3 text-xs text-zinc-500 dark:text-zinc-400">{e.consumers.join(', ')}</td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={3} className="px-5 py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  Sin resultados para &ldquo;{query}&rdquo;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface TokenTipografia {
  elemento: string;
  uso: string;
  clases: string;
  ejemplo: string;
}

// Clases dominantes observadas en components/*.tsx y app/globals.css (no son tokens de Tailwind config).
const TOKENS_TIPOGRAFIA: TokenTipografia[] = [
  { elemento: 'Familia base', uso: 'Todo el cuerpo (html, body)', clases: 'font-sans (Geist, var --font-geist-sans)', ejemplo: 'Tonwa Gym — Sala de Máquinas' },
  { elemento: 'Familia monoespaciada', uso: 'Códigos, RUT e identificadores (uso puntual)', clases: 'font-mono (Geist Mono)', ejemplo: '12.345.678-9' },
  { elemento: 'Título de página', uso: 'Encabezado principal de cada módulo', clases: 'text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50', ejemplo: 'Inventario de endpoints' },
  { elemento: 'Título de sección / tarjeta', uso: 'h2 y h3 dentro de un módulo', clases: 'text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50', ejemplo: 'Nueva reserva' },
  { elemento: 'Descripción', uso: 'Texto explicativo bajo un título', clases: 'text-sm text-zinc-600 dark:text-zinc-400', ejemplo: 'Rutas consumidas por el frontend.' },
  { elemento: 'Etiqueta de formulario', uso: 'label de campos (patrón mayoritario)', clases: 'block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400', ejemplo: 'Nombre completo' },
  { elemento: 'Encabezado de tabla (th)', uso: 'Cabecera de columnas', clases: 'text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400', ejemplo: 'Consumido desde' },
  { elemento: 'Celda de tabla (td)', uso: 'Texto principal de fila', clases: 'text-sm text-zinc-700 dark:text-zinc-300', ejemplo: 'Mantenedor de Personal' },
  { elemento: 'Celda numérica', uso: 'Montos, cupos, horas, conteos', clases: 'text-sm tabular-nums text-zinc-700 dark:text-zinc-300', ejemplo: '08:30 — 12 cupos' },
  { elemento: 'Texto secundario', uso: 'Subtexto dentro de celdas o tarjetas', clases: 'text-xs text-zinc-500 dark:text-zinc-400', ejemplo: 'Actualizado hace 5 min' },
  { elemento: 'Botón primario', uso: 'Acción principal (btn-primary-consistent)', clases: 'text-sm font-medium', ejemplo: 'Guardar' },
  { elemento: 'Botón compacto', uso: 'Acciones dentro de tarjetas y tablas', clases: 'text-xs font-semibold', ejemplo: 'Editar' },
  { elemento: 'Tabs', uso: 'Pestañas de módulo (tab-consistent)', clases: 'text-sm font-medium', ejemplo: 'Hoy' },
  { elemento: 'Badge / chip', uso: 'Estados, roles, contadores', clases: 'text-[11px] font-medium', ejemplo: 'Activo' },
  { elemento: 'Valor KPI', uso: 'Número destacado de tarjetas', clases: 'text-2xl font-semibold tracking-tight tabular-nums', ejemplo: '42' },
  { elemento: 'Ayuda / hint', uso: 'Mensajes de apoyo en formularios', clases: 'text-xs text-zinc-500 dark:text-zinc-400', ejemplo: 'Formato: 12.345.678-9' },
  { elemento: 'Ítem de menú lateral', uso: 'Sidebar (activo: font-medium, inactivo: font-normal)', clases: 'text-[13px]', ejemplo: 'Reservar Espacios' },
];

export function TipografiaEstilosPanel() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Tipografía y Estilos
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Tipografía dominante usada hoy en cada elemento. Fuente: Geist (sans) y Geist Mono, cargadas en app/layout.tsx.
        </p>
      </div>

      <div className="card-consistent overflow-x-auto">
        <table className="table-consistent">
          <thead>
            <tr>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Elemento</th>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Uso</th>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Clases</th>
              <th className="px-5 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Muestra</th>
            </tr>
          </thead>
          <tbody>
            {TOKENS_TIPOGRAFIA.map((t) => (
              <tr key={t.elemento}>
                <td className="px-5 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">{t.elemento}</td>
                <td className="px-5 py-3 text-xs text-zinc-500 dark:text-zinc-400">{t.uso}</td>
                <td className="px-5 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-300">{t.clases}</td>
                <td className="px-5 py-3">
                  <span className={t.clases.replace(/\(.*\)/, '').trim()}>{t.ejemplo}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
