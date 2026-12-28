'use client';

import {
  estadoReservaBadgeClass,
  RESERVAS_BADGE_BASE_CLASS,
  type Espacio,
  type ReservaEspacio,
  type SortKey,
} from './reservas-types';

interface ReservasTableProps {
  loading: boolean;
  sortedReservas: ReservaEspacio[];
  espacioMap: Map<number, Espacio>;
  canManage: boolean;
  mostrarCanceladas: boolean;
  canceladasCount: number;
  onToggleMostrarCanceladas: (value: boolean) => void;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  onToggleSort: (key: SortKey) => void;
  onOpenLlaves: (reserva: ReservaEspacio) => void;
  onEliminar: (id: number) => void;
}

const SORTABLE_COLUMNS: Array<[SortKey, string]> = [
  ['espacio', 'Espacio'],
  ['fecha', 'Fecha'],
  ['horario', 'Horario'],
  ['solicitante', 'Solicitante'],
  ['tipo_uso', 'Tipo de Uso'],
  ['estado', 'Estado'],
];

function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
  if (!active) {
    return (
      <svg
        className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 opacity-60 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m7 15 5 5 5-5" />
        <path d="m7 9 5-5 5 5" />
      </svg>
    );
  }
  return dir === 'asc' ? (
    <svg
      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m18 15-6-6-6 6" />
    </svg>
  ) : (
    <svg
      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function KeyIcon() {
  return (
    <svg
      className="w-4 h-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      className="w-4 h-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

function LlavesBadges({ reserva }: { reserva: ReservaEspacio }) {
  if (!reserva.llaves_entregadas && !reserva.llaves_devueltas) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {reserva.llaves_entregadas && (
        <span
          className={`${RESERVAS_BADGE_BASE_CLASS} bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60 tabular-nums`}
        >
          Llaves entregadas
          {reserva.hora_entrega_llaves ? ` · ${reserva.hora_entrega_llaves}` : ''}
        </span>
      )}
      {reserva.llaves_devueltas && (
        <span
          className={`${RESERVAS_BADGE_BASE_CLASS} bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60 tabular-nums`}
        >
          Devueltas
          {reserva.hora_devolucion_llaves ? ` · ${reserva.hora_devolucion_llaves}` : ''}
        </span>
      )}
    </div>
  );
}

export default function ReservasTable({
  loading,
  sortedReservas,
  espacioMap,
  canManage,
  mostrarCanceladas,
  canceladasCount,
  onToggleMostrarCanceladas,
  sortKey,
  sortDir,
  onToggleSort,
  onOpenLlaves,
  onEliminar,
}: ReservasTableProps) {
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            Reservas Programadas
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {sortedReservas.length} {sortedReservas.length === 1 ? 'reserva' : 'reservas'}
            <span className="hidden lg:inline"> · Haz clic en los encabezados para ordenar</span>
          </p>
        </div>

        <label className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={mostrarCanceladas}
            onChange={(e) => onToggleMostrarCanceladas(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 cursor-pointer"
          />
          <span>Mostrar canceladas</span>
          {canceladasCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-[11px] font-semibold tabular-nums text-zinc-600 dark:text-zinc-400">
              {canceladasCount}
            </span>
          )}
        </label>
      </div>

      {/* Vista móvil (< lg) */}
      <div className="lg:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
        {loading ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Cargando reservas...
          </p>
        ) : sortedReservas.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No hay reservas registradas.
          </p>
        ) : (
          sortedReservas.map((r) => {
            const esp = espacioMap.get(r.espacio_id);
            return (
              <article key={r.id} className="px-4 py-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 break-words">
                      {r.espacio_nombre || esp?.nombre || `Espacio #${r.espacio_id}`}
                    </p>
                    {r.notas && (
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 break-words">
                        {r.notas}
                      </p>
                    )}
                  </div>
                  <span
                    className={`${RESERVAS_BADGE_BASE_CLASS} shrink-0 uppercase tracking-wider ${estadoReservaBadgeClass(
                      r.estado
                    )}`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    {r.estado || 'confirmada'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Fecha
                    </dt>
                    <dd className="text-sm tabular-nums text-zinc-700 dark:text-zinc-300">
                      {r.fecha}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Horario
                    </dt>
                    <dd className="text-sm tabular-nums text-zinc-700 dark:text-zinc-300">
                      {r.hora_inicio} – {r.hora_fin}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Solicitante
                    </dt>
                    <dd className="text-sm text-zinc-800 dark:text-zinc-200 break-words">
                      {r.solicitante}
                      {r.rut && (
                        <span className="block text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {r.rut}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                      Tipo de uso
                    </dt>
                    <dd>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 capitalize">
                        {r.tipo_uso.replace(/_/g, ' ')}
                      </span>
                    </dd>
                  </div>
                </dl>

                <LlavesBadges reserva={r} />

                {canManage && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenLlaves(r)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
                    >
                      <KeyIcon />
                      <span>Llaves / Obs.</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEliminar(r.id)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
                    >
                      <TrashIcon />
                      <span>Eliminar</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Vista desktop (lg+) */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
            <tr>
              {SORTABLE_COLUMNS.map(([key, label]) => (
                <th
                  key={key}
                  className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  <button
                    type="button"
                    onClick={() => onToggleSort(key)}
                    className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>{label}</span>
                    <SortIcon active={sortKey === key} dir={sortDir} />
                  </button>
                </th>
              ))}
              {canManage && (
                <th className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Acciones
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {loading ? (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                >
                  Cargando reservas...
                </td>
              </tr>
            ) : sortedReservas.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                >
                  No hay reservas registradas.
                </td>
              </tr>
            ) : (
              sortedReservas.map((r) => {
                const esp = espacioMap.get(r.espacio_id);
                return (
                  <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                    <td className="px-5 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      <div>{r.espacio_nombre || esp?.nombre || `Espacio #${r.espacio_id}`}</div>
                      {r.notas && (
                        <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {r.notas}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-sm tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                      {r.fecha}
                    </td>
                    <td className="px-5 py-3 text-sm tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                      {r.hora_inicio} – {r.hora_fin}
                    </td>
                    <td className="px-5 py-3 text-sm text-zinc-800 dark:text-zinc-200">
                      <div>{r.solicitante}</div>
                      {r.rut && (
                        <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {r.rut}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 capitalize">
                        {r.tipo_uso.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1.5">
                        <span
                          className={`${RESERVAS_BADGE_BASE_CLASS} uppercase tracking-wider ${estadoReservaBadgeClass(
                            r.estado
                          )}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          {r.estado || 'confirmada'}
                        </span>
                        <LlavesBadges reserva={r} />
                      </div>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3 text-sm text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenLlaves(r)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
                          >
                            <KeyIcon />
                            <span>Llaves / Obs.</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEliminar(r.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
                          >
                            <TrashIcon />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
