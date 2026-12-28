'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  dedupeTiposUso,
  formatTipoResponsableLabel,
  getEstadoOperativoOptionLabel,
  RESERVAS_INPUT_CLASS,
  RESERVAS_LABEL_CLASS,
  RESERVAS_LABEL_HEADER_CLASS,
  RESERVAS_PRIMARY_BTN_CLASS,
  type Espacio,
  type InsumoReservaItem,
  type PrioridadInsumos,
  type ResponsableOption,
  type SolicitanteTipo,
  type TipoUsoOption,
} from './reservas-types';

interface ReservaFormCardProps {
  canEdit: boolean;
  activeEspacios: Espacio[];
  selectedEspacio?: Espacio;
  espacioId: string;
  onChangeEspacioId: (value: string) => void;
  fecha: string;
  fechaMinima: string;
  fechaMaxima: string;
  onChangeFecha: (value: string) => void;
  horaInicioOptions: string[];
  effectiveHoraInicio: string;
  onChangeHoraInicio: (value: string) => void;
  horaFinOptions: string[];
  effectiveHoraFin: string;
  onChangeHoraFin: (value: string) => void;
  tipoUso: string;
  tipoUsoCatalogo: TipoUsoOption[];
  onSelectTipoUso: (value: string) => void;
  onOpenTipoUsoModal: () => void;
  solicitanteTipo: SolicitanteTipo;
  onChangeSolicitanteTipo: (nextTipo: SolicitanteTipo) => void;
  responsables: ResponsableOption[];
  selectedResponsableId: string;
  responsableSearch: string;
  onChangeResponsableSearch: (value: string) => void;
  onSelectResponsable: (respId: string) => void;
  solicitante: string;
  onChangeSolicitante: (value: string) => void;
  rut: string;
  onChangeRut: (value: string) => void;
  telefono: string;
  onChangeTelefono: (value: string) => void;
  correo: string;
  onChangeCorreo: (value: string) => void;
  notas: string;
  onChangeNotas: (value: string) => void;
  solicitudInsumosActiva: boolean;
  insumosReserva: InsumoReservaItem[];
  notasInsumos: string;
  prioridadInsumos: PrioridadInsumos;
  onOpenInsumosModal: () => void;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export default function ReservaFormCard({
  canEdit,
  activeEspacios,
  selectedEspacio,
  espacioId,
  onChangeEspacioId,
  fecha,
  fechaMinima,
  fechaMaxima,
  onChangeFecha,
  horaInicioOptions,
  effectiveHoraInicio,
  onChangeHoraInicio,
  horaFinOptions,
  effectiveHoraFin,
  onChangeHoraFin,
  tipoUso,
  tipoUsoCatalogo,
  onSelectTipoUso,
  onOpenTipoUsoModal,
  solicitanteTipo,
  onChangeSolicitanteTipo,
  responsables,
  selectedResponsableId,
  responsableSearch,
  onChangeResponsableSearch,
  onSelectResponsable,
  solicitante,
  onChangeSolicitante,
  rut,
  onChangeRut,
  telefono,
  onChangeTelefono,
  correo,
  onChangeCorreo,
  notas,
  onChangeNotas,
  solicitudInsumosActiva,
  insumosReserva,
  notasInsumos,
  prioridadInsumos,
  onOpenInsumosModal,
  submitting,
  onSubmit,
}: ReservaFormCardProps) {
  const [tipoUsoQuery, setTipoUsoQuery] = useState('');
  const [tipoUsoOpen, setTipoUsoOpen] = useState(false);
  const [responsableOpen, setResponsableOpen] = useState(false);

  const tipoUsoRef = useRef<HTMLDivElement | null>(null);
  const responsableRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!tipoUsoOpen && !responsableOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (tipoUsoOpen && tipoUsoRef.current && !tipoUsoRef.current.contains(target)) {
        setTipoUsoOpen(false);
        setTipoUsoQuery('');
      }
      if (responsableOpen && responsableRef.current && !responsableRef.current.contains(target)) {
        setResponsableOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (tipoUsoOpen) {
        setTipoUsoOpen(false);
        setTipoUsoQuery('');
      }
      if (responsableOpen) {
        setResponsableOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tipoUsoOpen, responsableOpen]);

  const uniqueTiposUso = useMemo(() => dedupeTiposUso(tipoUsoCatalogo), [tipoUsoCatalogo]);

  const filteredTiposUso = useMemo(() => {
    const query = tipoUsoQuery.trim().toLowerCase();
    if (!query) return uniqueTiposUso;
    return uniqueTiposUso.filter((item) => item.label.toLowerCase().includes(query));
  }, [uniqueTiposUso, tipoUsoQuery]);

  const filteredResponsables = useMemo(() => {
    const query = responsableSearch.trim().toLowerCase();
    if (!query) return responsables;
    return responsables.filter((item) => item.nombre.toLowerCase().includes(query));
  }, [responsables, responsableSearch]);

  const selectedTipoUsoLabel =
    uniqueTiposUso.find((item) => item.value === tipoUso)?.label || tipoUso;

  const estadoOperativoActual = selectedEspacio?.estado_operativo ?? 'operativo';
  const espacioOperativo = estadoOperativoActual === 'operativo';
  const hasInsumosSummary =
    solicitudInsumosActiva && (insumosReserva.length > 0 || notasInsumos.trim().length > 0);

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            Nueva reserva
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Selecciona el espacio, bloque horario, solicitante y notas opcionales.
          </p>
        </div>
        {selectedEspacio && (
          <span className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1 rounded-lg text-xs font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
            Capacidad máx.: {selectedEspacio.capacidad_default} personas
          </span>
        )}
      </div>

      <form onSubmit={onSubmit} className="space-y-5">
        {/* Sección 1 — Espacio y horario */}
        <div className="space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            1. Espacio y horario
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-2 lg:col-span-5">
              <label htmlFor="reserva-espacio-select" className={RESERVAS_LABEL_CLASS}>
                Espacio
              </label>
              <select
                id="reserva-espacio-select"
                required
                value={espacioId}
                onChange={(e) => onChangeEspacioId(e.target.value)}
                className={RESERVAS_INPUT_CLASS}
              >
                {activeEspacios.length === 0 && (
                  <option value="">Sin espacios disponibles</option>
                )}
                {activeEspacios.map((esp) => {
                  const estadoOp = esp.estado_operativo ?? 'operativo';
                  const isDisabled = estadoOp !== 'operativo';
                  const statusSuffix = getEstadoOperativoOptionLabel(estadoOp);
                  return (
                    <option key={esp.id} value={esp.id} disabled={isDisabled}>
                      {esp.nombre} (Máx. {esp.capacidad_default})
                      {statusSuffix ? ` ${statusSuffix}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="reserva-fecha-input" className={RESERVAS_LABEL_CLASS}>
                Fecha
              </label>
              <input
                id="reserva-fecha-input"
                name="fecha"
                type="date"
                required
                min={fechaMinima}
                max={fechaMaxima}
                value={fecha}
                onChange={(e) => onChangeFecha(e.target.value)}
                className={`${RESERVAS_INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="reserva-hora-inicio-select" className={RESERVAS_LABEL_CLASS}>
                Inicio (bloques 30m)
              </label>
              <select
                id="reserva-hora-inicio-select"
                name="hora_inicio"
                required
                disabled={!espacioOperativo || horaInicioOptions.length === 0}
                value={effectiveHoraInicio}
                onChange={(e) => onChangeHoraInicio(e.target.value)}
                className={`${RESERVAS_INPUT_CLASS} tabular-nums disabled:opacity-50`}
              >
                {horaInicioOptions.length === 0 ? (
                  <option value="">Sin horario disponible</option>
                ) : (
                  horaInicioOptions.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="reserva-hora-fin-select" className={RESERVAS_LABEL_CLASS}>
                Fin (bloques 30m)
              </label>
              <select
                id="reserva-hora-fin-select"
                name="hora_fin"
                required
                disabled={!espacioOperativo || horaFinOptions.length === 0}
                value={effectiveHoraFin}
                onChange={(e) => onChangeHoraFin(e.target.value)}
                className={`${RESERVAS_INPUT_CLASS} tabular-nums disabled:opacity-50`}
              >
                {horaFinOptions.length === 0 ? (
                  <option value="">—</option>
                ) : (
                  horaFinOptions.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {!espacioOperativo && selectedEspacio && (
            <p
              role="status"
              className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
            >
              Este espacio se encuentra {getEstadoOperativoOptionLabel(estadoOperativoActual).replace(/[()]/g, '').toLowerCase()}
              {selectedEspacio.motivo_estado ? `: ${selectedEspacio.motivo_estado}.` : ' y no admite nuevas reservas.'}
            </p>
          )}

          {espacioOperativo && horaInicioOptions.length === 0 && (
            <p
              role="status"
              className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
            >
              No hay horarios configurados para este espacio en la fecha elegida.
            </p>
          )}
        </div>

        {/* Sección 2 — Tipo de uso y solicitante */}
        <div className="space-y-4 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            2. Tipo de uso y solicitante
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            {/* Tipo de uso */}
            <div ref={tipoUsoRef} className="relative lg:col-span-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="tipo-uso-search" className={RESERVAS_LABEL_HEADER_CLASS}>
                  Tipo de uso
                </label>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setTipoUsoOpen(false);
                      setTipoUsoQuery('');
                      onOpenTipoUsoModal();
                    }}
                    className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    + Crear tipo
                  </button>
                )}
              </div>
              <input
                id="tipo-uso-search"
                role="combobox"
                aria-expanded={tipoUsoOpen}
                aria-controls="tipo-uso-options"
                aria-autocomplete="list"
                value={tipoUsoOpen ? tipoUsoQuery : selectedTipoUsoLabel}
                onFocus={() => {
                  setTipoUsoQuery('');
                  setTipoUsoOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setTipoUsoOpen(false);
                    setTipoUsoQuery('');
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    document.querySelector<HTMLButtonElement>('#tipo-uso-options button')?.focus();
                  } else if (e.key === 'Enter' && tipoUsoOpen) {
                    const first = filteredTiposUso[0];
                    if (first) {
                      e.preventDefault();
                      onSelectTipoUso(first.value);
                      setTipoUsoQuery('');
                      setTipoUsoOpen(false);
                    }
                  }
                }}
                onChange={(e) => {
                  setTipoUsoQuery(e.target.value);
                  setTipoUsoOpen(true);
                }}
                placeholder="Buscar tipo de uso..."
                className={RESERVAS_INPUT_CLASS}
              />
              {tipoUsoOpen && (
                <div
                  id="tipo-uso-options"
                  role="listbox"
                  className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg"
                >
                  {filteredTiposUso.map((item) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={item.value === tipoUso}
                      key={item.value}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setTipoUsoOpen(false);
                          setTipoUsoQuery('');
                          document.getElementById('tipo-uso-search')?.focus();
                        }
                      }}
                      onClick={() => {
                        onSelectTipoUso(item.value);
                        setTipoUsoQuery('');
                        setTipoUsoOpen(false);
                      }}
                      className={`block w-full px-3 py-2 text-left text-sm transition cursor-pointer ${
                        item.value === tipoUso
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  {filteredTiposUso.length === 0 && (
                    <p className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                      Sin coincidencias.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Solicitante toggle (padre -> hijo, antes del buscador interno) */}
            <div className="lg:col-span-4">
              <fieldset>
                <legend className={RESERVAS_LABEL_CLASS}>Solicitante</legend>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={solicitanteTipo === 'interno'}
                    onClick={() => {
                      setResponsableOpen(false);
                      onChangeSolicitanteTipo('interno');
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                      solicitanteTipo === 'interno'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    Funcionario interno
                  </button>
                  <button
                    type="button"
                    aria-pressed={solicitanteTipo === 'externo'}
                    onClick={() => {
                      setResponsableOpen(false);
                      onChangeSolicitanteTipo('externo');
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                      solicitanteTipo === 'externo'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    Externo
                  </button>
                </div>
              </fieldset>
            </div>

            {solicitanteTipo === 'interno' && (
              <div ref={responsableRef} className="relative md:col-span-2 lg:col-span-4">
                <label htmlFor="reserva-responsable-search" className={RESERVAS_LABEL_CLASS}>
                  Funcionario / responsable interno
                </label>
                <input
                  id="reserva-responsable-search"
                  role="combobox"
                  aria-expanded={responsableOpen}
                  aria-controls="responsable-options"
                  aria-autocomplete="list"
                  value={responsableSearch}
                  onFocus={() => setResponsableOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setResponsableOpen(false);
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      document.querySelector<HTMLButtonElement>('#responsable-options button')?.focus();
                    }
                  }}
                  onChange={(e) => {
                    onChangeResponsableSearch(e.target.value);
                    setResponsableOpen(true);
                  }}
                  placeholder="Buscar por nombre..."
                  className={RESERVAS_INPUT_CLASS}
                />
                {responsableOpen && (
                  <div
                    id="responsable-options"
                    role="listbox"
                    className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg"
                  >
                    {filteredResponsables.map((resp) => (
                      <button
                        key={resp.id}
                        type="button"
                        role="option"
                        aria-selected={String(resp.id) === selectedResponsableId}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setResponsableOpen(false);
                            document.getElementById('reserva-responsable-search')?.focus();
                          }
                        }}
                        onClick={() => {
                          onSelectResponsable(String(resp.id));
                          setResponsableOpen(false);
                        }}
                        className={`block w-full px-3 py-2 text-left text-sm transition cursor-pointer ${
                          String(resp.id) === selectedResponsableId
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {resp.nombre}{' '}
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                          ({formatTipoResponsableLabel(resp.tipo)})
                        </span>
                      </button>
                    ))}
                    {filteredResponsables.length === 0 && (
                      <p className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                        No se encontraron funcionarios.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {solicitanteTipo === 'externo' && (
              <>
                <div className="lg:col-span-4">
                  <label htmlFor="reserva-externo-nombre" className={RESERVAS_LABEL_CLASS}>
                    Nombre completo *
                  </label>
                  <input
                    id="reserva-externo-nombre"
                    type="text"
                    required
                    value={solicitante}
                    onChange={(e) => onChangeSolicitante(e.target.value)}
                    placeholder="Nombre y apellido"
                    className={RESERVAS_INPUT_CLASS}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="reserva-externo-rut" className={RESERVAS_LABEL_CLASS}>
                    RUT *
                  </label>
                  <input
                    id="reserva-externo-rut"
                    type="text"
                    required
                    value={rut}
                    onChange={(e) => onChangeRut(e.target.value)}
                    placeholder="12.345.678-9"
                    className={`${RESERVAS_INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div className="lg:col-span-3">
                  <label htmlFor="reserva-externo-telefono" className={RESERVAS_LABEL_CLASS}>
                    Teléfono *
                  </label>
                  <input
                    id="reserva-externo-telefono"
                    type="tel"
                    required
                    value={telefono}
                    onChange={(e) => onChangeTelefono(e.target.value)}
                    placeholder="+56 9 1234 5678"
                    className={`${RESERVAS_INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div className="lg:col-span-3">
                  <label htmlFor="reserva-externo-correo" className={RESERVAS_LABEL_CLASS}>
                    Correo *
                  </label>
                  <input
                    id="reserva-externo-correo"
                    type="email"
                    required
                    value={correo}
                    onChange={(e) => onChangeCorreo(e.target.value)}
                    placeholder="correo@ejemplo.cl"
                    className={RESERVAS_INPUT_CLASS}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sección 3 — Notas e insumos + acciones */}
        <div className="space-y-4 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            3. Notas e insumos
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-2 lg:col-span-8">
              <label htmlFor="reserva-notas-input" className={RESERVAS_LABEL_CLASS}>
                Notas / Actividad
              </label>
              <input
                id="reserva-notas-input"
                type="text"
                value={notas}
                onChange={(e) => onChangeNotas(e.target.value)}
                placeholder="Ej. Partido amistoso vóleibol, entrenamiento equipo"
                className={RESERVAS_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2 lg:col-span-4">
              <button
                type="button"
                onClick={onOpenInsumosModal}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 text-sm font-medium transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                  <path d="m3.3 7 8.7 5 8.7-5" />
                  <path d="M12 22V12" />
                </svg>
                <span>+ Solicitar insumos (opcional)</span>
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            {hasInsumosSummary && (
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                <span>
                  {insumosReserva.length > 0
                    ? `${insumosReserva.length} ${insumosReserva.length === 1 ? 'insumo' : 'insumos'}`
                    : 'Notas de insumos'}
                  {' · '}prioridad {prioridadInsumos}
                </span>
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting || !espacioOperativo || !effectiveHoraInicio || !effectiveHoraFin}
            className={`${RESERVAS_PRIMARY_BTN_CLASS} sm:ml-auto w-full sm:w-auto`}
          >
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 2v4" />
              <path d="M16 2v4" />
              <rect width="18" height="18" x="3" y="4" rx="2" />
              <path d="M3 10h18" />
              <path d="m9 16 2 2 4-4" />
            </svg>
            <span>{submitting ? 'Reservando...' : 'Reservar'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
