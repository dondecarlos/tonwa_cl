'use client';

import { useEffect, useMemo, useState } from 'react';
import { obtenerFechaHoraChile } from '@/lib/chile-time';
import {
  RESERVAS_INPUT_CLASS,
  RESERVAS_LABEL_CLASS,
  RESERVAS_PRIMARY_BTN_CLASS,
  RESERVAS_SECONDARY_BTN_CLASS,
  type Espacio,
  type InsumoReservaItem,
  type InventarioOption,
  type PrioridadInsumos,
  type ReservaEspacio,
} from './reservas-types';

function CloseModalButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Cerrar modal"
      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
    >
      <svg
        className="w-4 h-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

interface ReservaInsumosModalProps {
  open: boolean;
  espacioNombre: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  tituloInsumos: string;
  onChangeTitulo: (value: string) => void;
  prioridadInsumos: PrioridadInsumos;
  onChangePrioridad: (value: PrioridadInsumos) => void;
  inventarioOptions: InventarioOption[];
  insumosReserva: InsumoReservaItem[];
  onAddInsumo: (item: InsumoReservaItem) => void;
  onRemoveInsumo: (index: number) => void;
  notasInsumos: string;
  onChangeNotas: (value: string) => void;
  onClose: () => void;
  onCancelSolicitud: () => void;
}

export function ReservaInsumosModal({
  open,
  espacioNombre,
  fecha,
  horaInicio,
  horaFin,
  tituloInsumos,
  onChangeTitulo,
  prioridadInsumos,
  onChangePrioridad,
  inventarioOptions,
  insumosReserva,
  onAddInsumo,
  onRemoveInsumo,
  notasInsumos,
  onChangeNotas,
  onClose,
  onCancelSolicitud,
}: ReservaInsumosModalProps) {
  const [insumoSearch, setInsumoSearch] = useState('');
  const [insumoSelectId, setInsumoSelectId] = useState('');
  const [insumoCustom, setInsumoCustom] = useState('');
  const [insumoQty, setInsumoQty] = useState(1);
  const [insumoError, setInsumoError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const filteredInventario = useMemo(() => {
    const query = insumoSearch.trim().toLowerCase();
    if (!query) return inventarioOptions;
    return inventarioOptions.filter((it) => it.nombre.toLowerCase().includes(query));
  }, [inventarioOptions, insumoSearch]);

  const solicitadoPorItemId = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of insumosReserva) {
      if (item.item_id !== null) {
        map.set(item.item_id, (map.get(item.item_id) ?? 0) + item.cantidad_solicitada);
      }
    }
    return map;
  }, [insumosReserva]);

  const selectedItem = useMemo(
    () =>
      insumoSelectId
        ? inventarioOptions.find((it) => String(it.id) === insumoSelectId) ?? null
        : null,
    [inventarioOptions, insumoSelectId]
  );

  const restanteSelected = selectedItem
    ? Math.max(0, selectedItem.stock_disponible - (solicitadoPorItemId.get(selectedItem.id) ?? 0))
    : null;

  if (!open) return null;

  const handleAgregar = () => {
    if (insumoSelectId) {
      const found = selectedItem ?? inventarioOptions.find((i) => i.id === Number(insumoSelectId));
      if (!found) return;
      const yaSolicitado = solicitadoPorItemId.get(found.id) ?? 0;
      const restante = Math.max(0, found.stock_disponible - yaSolicitado);
      const cantidad = Math.max(1, insumoQty);

      if (restante <= 0) {
        setInsumoError(`No queda stock disponible de ${found.nombre}.`);
        return;
      }
      if (cantidad > restante) {
        setInsumoError(
          `Solo quedan ${restante} disponibles de ${found.nombre} (stock total: ${found.stock_disponible}).`
        );
        return;
      }

      setInsumoError(null);
      onAddInsumo({
        item_id: found.id,
        item_nombre: found.nombre,
        cantidad_solicitada: cantidad,
      });
      setInsumoSelectId('');
      setInsumoQty(1);
    } else if (insumoCustom.trim()) {
      setInsumoError(null);
      onAddInsumo({
        item_id: null,
        item_nombre: insumoCustom.trim(),
        cantidad_solicitada: Math.max(1, insumoQty),
      });
      setInsumoCustom('');
      setInsumoQty(1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reserva-insumos-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="reserva-insumos-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
            >
              Nueva Solicitud / Ticket de insumos
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              Destino: Inventario · {espacioNombre || 'Espacio'} · {fecha} {horaInicio}–{horaFin}
            </p>
          </div>
          <CloseModalButton onClick={onClose} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="insumos-titulo" className={RESERVAS_LABEL_CLASS}>
              Título
            </label>
            <input
              id="insumos-titulo"
              type="text"
              value={tituloInsumos}
              onChange={(e) => onChangeTitulo(e.target.value)}
              className={RESERVAS_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="insumos-prioridad" className={RESERVAS_LABEL_CLASS}>
              Prioridad
            </label>
            <select
              id="insumos-prioridad"
              value={prioridadInsumos}
              onChange={(e) => onChangePrioridad(e.target.value as PrioridadInsumos)}
              className={RESERVAS_INPUT_CLASS}
            >
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="reserva-insumo-search" className={RESERVAS_LABEL_CLASS}>
            Buscar insumo disponible
          </label>
          <input
            id="reserva-insumo-search"
            type="text"
            value={insumoSearch}
            onChange={(e) => setInsumoSearch(e.target.value)}
            placeholder="Escribe el nombre del artículo..."
            className={RESERVAS_INPUT_CLASS}
          />
          <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {filteredInventario.map((it) => {
              const yaSolicitado = solicitadoPorItemId.get(it.id) ?? 0;
              const restante = Math.max(0, it.stock_disponible - yaSolicitado);
              const sinStock = restante === 0;
              const selected = insumoSelectId === String(it.id);
              return (
                <button
                  key={it.id}
                  type="button"
                  disabled={sinStock}
                  onClick={() => {
                    if (sinStock) return;
                    setInsumoSelectId(String(it.id));
                    setInsumoCustom('');
                    setInsumoError(null);
                  }}
                  className={`flex items-center justify-between gap-2 w-full px-3 py-2 text-left text-xs transition ${
                    sinStock
                      ? 'opacity-50 cursor-not-allowed text-zinc-400 dark:text-zinc-500'
                      : selected
                        ? 'cursor-pointer bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium'
                        : 'cursor-pointer text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <span className="truncate">{it.nombre}</span>
                  <span className="tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                    {sinStock ? 'Sin stock' : `disp. ${restante}`}
                  </span>
                </button>
              );
            })}
            {filteredInventario.length === 0 && (
              <p className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                Sin coincidencias en el catálogo.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Artículo seleccionado o personalizado
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-[160px] flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-600 dark:text-zinc-300 truncate">
              {selectedItem?.nombre || 'Selecciona un artículo arriba'}
            </span>
            <input
              type="text"
              value={insumoCustom}
              onChange={(e) => {
                setInsumoCustom(e.target.value);
                setInsumoError(null);
                if (e.target.value) setInsumoSelectId('');
              }}
              placeholder="O escribir ej: Parlante, Alargador"
              className="flex-1 min-w-[160px] px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
            <input
              type="number"
              min={1}
              max={restanteSelected !== null ? restanteSelected : undefined}
              value={insumoQty}
              onChange={(e) => {
                setInsumoError(null);
                const next = Math.max(1, Number(e.target.value) || 1);
                if (restanteSelected !== null) {
                  setInsumoQty(restanteSelected > 0 ? Math.min(next, restanteSelected) : 1);
                  return;
                }
                setInsumoQty(next);
              }}
              aria-label="Cantidad de insumo"
              className="w-20 px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
            <button
              type="button"
              onClick={handleAgregar}
              className="px-3.5 py-2 rounded-lg bg-zinc-800 dark:bg-zinc-700 text-white text-xs font-medium hover:bg-zinc-700 dark:hover:bg-zinc-600 transition cursor-pointer"
            >
              + Agregar insumo
            </button>
          </div>
          {insumoError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {insumoError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="insumos-notas" className={RESERVAS_LABEL_CLASS}>
            Notas / artículos que no aparecen
          </label>
          <input
            id="insumos-notas"
            type="text"
            value={notasInsumos}
            onChange={(e) => onChangeNotas(e.target.value)}
            placeholder="Describe aquí los insumos no encontrados"
            className={RESERVAS_INPUT_CLASS}
          />
        </div>

        {insumosReserva.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {insumosReserva.map((it, idx) => (
              <span
                key={`${it.item_nombre}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs text-emerald-800 dark:text-emerald-200"
              >
                <strong className="tabular-nums">{it.cantidad_solicitada}×</strong>
                <span>{it.item_nombre}</span>
                <button
                  type="button"
                  onClick={() => {
                    setInsumoError(null);
                    onRemoveInsumo(idx);
                  }}
                  aria-label={`Quitar ${it.item_nombre}`}
                  className="ml-0.5 text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <button
            type="button"
            onClick={onCancelSolicitud}
            className={RESERVAS_SECONDARY_BTN_CLASS}
          >
            Cancelar solicitud
          </button>
          <button
            type="button"
            onClick={onClose}
            className={RESERVAS_PRIMARY_BTN_CLASS}
          >
            Guardar solicitud
          </button>
        </div>
      </section>
    </div>
  );
}

interface TipoUsoModalProps {
  open: boolean;
  nuevoTipoUso: string;
  onChangeNuevoTipoUso: (value: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function TipoUsoModal({
  open,
  nuevoTipoUso,
  onChangeNuevoTipoUso,
  saving,
  onClose,
  onSubmit,
}: TipoUsoModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="tipo-uso-modal-title"
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            id="tipo-uso-modal-title"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
          >
            Crear tipo de uso
          </h3>
          <CloseModalButton onClick={onClose} />
        </div>

        <div>
          <label htmlFor="nuevo-tipo-uso" className={RESERVAS_LABEL_CLASS}>
            Nombre (máximo 60 caracteres)
          </label>
          <input
            id="nuevo-tipo-uso"
            type="text"
            required
            maxLength={60}
            autoFocus
            value={nuevoTipoUso}
            onChange={(e) => onChangeNuevoTipoUso(e.target.value)}
            placeholder="Ej. Taller formativo"
            className={RESERVAS_INPUT_CLASS}
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <button type="button" onClick={onClose} className={RESERVAS_SECONDARY_BTN_CLASS}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={RESERVAS_PRIMARY_BTN_CLASS}>
            {saving ? 'Guardando…' : 'Guardar tipo'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ReservaLlavesModalProps {
  reserva: ReservaEspacio | null;
  espacioMap: Map<number, Espacio>;
  llavesEntregadas: boolean;
  onChangeLlavesEntregadas: (value: boolean) => void;
  horaEntrega: string;
  onChangeHoraEntrega: (value: string) => void;
  obsInicio: string;
  onChangeObsInicio: (value: string) => void;
  llavesDevueltas: boolean;
  onChangeLlavesDevueltas: (value: boolean) => void;
  horaDevolucion: string;
  onChangeHoraDevolucion: (value: string) => void;
  obsFin: string;
  onChangeObsFin: (value: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ReservaLlavesModal({
  reserva,
  espacioMap,
  llavesEntregadas,
  onChangeLlavesEntregadas,
  horaEntrega,
  onChangeHoraEntrega,
  obsInicio,
  onChangeObsInicio,
  llavesDevueltas,
  onChangeLlavesDevueltas,
  horaDevolucion,
  onChangeHoraDevolucion,
  obsFin,
  onChangeObsFin,
  saving,
  onClose,
  onSubmit,
}: ReservaLlavesModalProps) {
  useEffect(() => {
    if (!reserva) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [reserva, onClose]);

  if (!reserva) return null;

  const espacioNombre =
    reserva.espacio_nombre ||
    espacioMap.get(reserva.espacio_id)?.nombre ||
    `Espacio #${reserva.espacio_id}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-llaves-title"
        className="max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-800 w-full max-w-lg p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="modal-llaves-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
            >
              Control de Llaves y Observaciones
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {espacioNombre} · {reserva.fecha} ({reserva.hora_inicio}–{reserva.hora_fin}) ·{' '}
              {reserva.solicitante}
            </p>
          </div>
          <CloseModalButton onClick={onClose} />
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {/* Inicio de actividad */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Inicio de actividad
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={llavesEntregadas}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChangeLlavesEntregadas(checked);
                    if (checked && !horaEntrega) {
                      onChangeHoraEntrega(obtenerFechaHoraChile().hora);
                    }
                  }}
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Llaves entregadas</span>
              </label>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="modal-hora-entrega"
                  className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Hora de entrega
                </label>
                <input
                  id="modal-hora-entrega"
                  type="time"
                  value={horaEntrega}
                  onChange={(e) => onChangeHoraEntrega(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="modal-obs-inicio" className={RESERVAS_LABEL_CLASS}>
                Observaciones de inicio
              </label>
              <textarea
                id="modal-obs-inicio"
                rows={2}
                maxLength={500}
                value={obsInicio}
                onChange={(e) => onChangeObsInicio(e.target.value)}
                placeholder="Estado de la sala, equipamiento entregado o notas al iniciar..."
                className={RESERVAS_INPUT_CLASS}
              />
            </div>
          </div>

          {/* Término de actividad */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Término de actividad
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={llavesDevueltas}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChangeLlavesDevueltas(checked);
                    if (checked && !horaDevolucion) {
                      onChangeHoraDevolucion(obtenerFechaHoraChile().hora);
                    }
                  }}
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Llaves devueltas</span>
              </label>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="modal-hora-devolucion"
                  className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Hora de devolución
                </label>
                <input
                  id="modal-hora-devolucion"
                  type="time"
                  value={horaDevolucion}
                  onChange={(e) => onChangeHoraDevolucion(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="modal-obs-fin" className={RESERVAS_LABEL_CLASS}>
                Observaciones de término
              </label>
              <textarea
                id="modal-obs-fin"
                rows={2}
                maxLength={1000}
                value={obsFin}
                onChange={(e) => onChangeObsFin(e.target.value)}
                placeholder="Novedades al finalizar, estado de luces/equipos o cierre..."
                className={RESERVAS_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-4">
            <button type="button" onClick={onClose} className={RESERVAS_SECONDARY_BTN_CLASS}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={RESERVAS_PRIMARY_BTN_CLASS}>
              {saving ? 'Guardando...' : 'Guardar Registro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
