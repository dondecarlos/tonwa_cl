'use client';

import { useCallback, useEffect, useState } from 'react';

interface CorreoPanelProps {
  canEdit?: boolean;
}

interface CorreoAlertasState {
  aforo_100: boolean;
  incidentes_criticos: boolean;
  resumen_diario: boolean;
}

interface CorreoEstadoConfig {
  alias: string;
  destino: string;
  proveedor: string;
  activo: boolean;
  alertas: CorreoAlertasState;
  updated_at?: string | null;
}

const DEFAULT_CORREO_STATE: CorreoEstadoConfig = {
  alias: 'carlos@tonwa.cl',
  destino: 'cdiaz.sentra@gmail.com',
  proveedor: 'Cloudflare Email Routing',
  activo: true,
  alertas: {
    aforo_100: true,
    incidentes_criticos: true,
    resumen_diario: true,
  },
  updated_at: null,
};

const ALERTA_DEFINITIONS: {
  key: keyof CorreoAlertasState;
  title: string;
  description: string;
}[] = [
  {
    key: 'aforo_100',
    title: 'Aforo 100%',
    description:
      'Envía una notificación inmediata cuando la Sala de Máquinas alcanza su capacidad máxima de cupos.',
  },
  {
    key: 'incidentes_criticos',
    title: 'Incidentes críticos',
    description:
      'Alerta cuando se registra un incidente de prioridad alta o crítica en la bitácora del recinto.',
  },
  {
    key: 'resumen_diario',
    title: 'Resumen diario',
    description:
      'Envía al cierre de jornada el consolidado de asistencias, reservas de salas y novedades operativas.',
  },
];

function normalizeCorreoResponse(raw: unknown): CorreoEstadoConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CORREO_STATE;
  const obj = raw as Record<string, unknown>;
  const root = (obj.estado && typeof obj.estado === 'object' ? obj.estado : obj) as Record<
    string,
    unknown
  >;
  const alertasObj =
    root.alertas && typeof root.alertas === 'object'
      ? (root.alertas as Record<string, unknown>)
      : root;

  const estadoStr = typeof root.estado === 'string' ? root.estado.trim().toLowerCase() : '';
  const activo =
    root.activo !== undefined
      ? Boolean(root.activo)
      : estadoStr
      ? estadoStr === 'activo'
      : true;

  return {
    alias: String(root.correo_sistema ?? root.alias ?? root.origen ?? 'carlos@tonwa.cl'),
    destino: String(root.correo_destino ?? root.destino ?? 'cdiaz.sentra@gmail.com'),
    proveedor: String(root.proveedor ?? 'Cloudflare Email Routing'),
    activo,
    alertas: {
      aforo_100: Boolean(
        alertasObj.aforo ?? alertasObj.aforo_100 ?? alertasObj.aforo100 ?? true
      ),
      incidentes_criticos: Boolean(
        alertasObj.incidentes ??
          alertasObj.incidentes_criticos ??
          alertasObj.incidentesCriticos ??
          true
      ),
      resumen_diario: Boolean(
        alertasObj.resumen_diario ?? alertasObj.resumenDiario ?? true
      ),
    },
    updated_at: typeof root.updated_at === 'string' ? root.updated_at : null,
  };
}

export default function CorreoPanel({ canEdit = true }: CorreoPanelProps) {
  const [config, setConfig] = useState<CorreoEstadoConfig>(DEFAULT_CORREO_STATE);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  const fetchEstado = useCallback(async (): Promise<{
    nextConfig: CorreoEstadoConfig;
    notice: string | null;
  }> => {
    try {
      const res = await fetch('/api/correo-estado', { cache: 'no-store' });
      if (!res.ok) {
        return {
          nextConfig: DEFAULT_CORREO_STATE,
          notice:
            'Mostrando configuración base de Cloudflare Email Routing (/api/correo-estado pendiente de sincronización).',
        };
      }
      const data = await res.json();
      return {
        nextConfig: normalizeCorreoResponse(data),
        notice: null,
      };
    } catch {
      return {
        nextConfig: DEFAULT_CORREO_STATE,
        notice: 'No se pudo consultar /api/correo-estado; mostrando estado base.',
      };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchEstado().then(({ nextConfig, notice }) => {
      if (!active) return;
      setConfig(nextConfig);
      setApiNotice(notice);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchEstado]);

  const handleToggleAlerta = async (key: keyof CorreoAlertasState) => {
    if (!canEdit || savingKey) return;

    const previous = config;
    const nextAlertas: CorreoAlertasState = {
      ...config.alertas,
      [key]: !config.alertas[key],
    };

    setConfig((prev) => ({ ...prev, alertas: nextAlertas }));
    setSavingKey(key);
    setFeedback(null);

    try {
      const res = await fetch('/api/correo-estado', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertas: {
            aforo: nextAlertas.aforo_100,
            incidentes: nextAlertas.incidentes_criticos,
            resumen_diario: nextAlertas.resumen_diario,
          },
          correo_alerta_aforo: nextAlertas.aforo_100,
          correo_alerta_incidentes: nextAlertas.incidentes_criticos,
          correo_resumen_diario: nextAlertas.resumen_diario,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setConfig(previous);
        setFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string'
              ? data.error
              : `No se pudo actualizar la alerta (HTTP ${res.status}).`,
        });
        return;
      }

      if (data && (data.alertas || data.estado || data.alias)) {
        setConfig(normalizeCorreoResponse(data));
      }
      setApiNotice(null);
      setFeedback({
        type: 'success',
        message: 'Preferencias de alertas de correo actualizadas.',
      });
    } catch {
      setConfig(previous);
      setFeedback({
        type: 'error',
        message: 'Error de conexión al guardar en /api/correo-estado.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const [sendingTest, setSendingTest] = useState(false);

  const handleEnviarPrueba = async () => {
    if (!canEdit || sendingTest) return;
    setSendingTest(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/correo-estado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string'
              ? data.error
              : `No se pudo enviar el correo de prueba (HTTP ${res.status}).`,
        });
        return;
      }
      setFeedback({
        type: 'success',
        message:
          typeof data?.message === 'string'
            ? data.message
            : `Correo enviado correctamente a ${config.destino}.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Error de conexión al enviar correo de prueba.',
      });
    } finally {
      setSendingTest(false);
    }
  };

  const activeAlertsCount = Object.values(config.alertas).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Visible Routing Configuration Card */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Correo Institucional y Enrutamiento
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Envío saliente y recepción activa vía Cloudflare Email Routing
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => void handleEnviarPrueba()}
              disabled={sendingTest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium transition shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
              <span>{sendingTest ? 'Enviando...' : 'Enviar correo de prueba'}</span>
            </button>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border self-start ${
              config.activo
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                config.activo ? 'bg-emerald-500' : 'bg-zinc-400'
              }`}
            />
            <span>{config.activo ? 'Activo' : 'Inactivo'}</span>
          </span>
        </div>

        {/* Route Visualization */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Dirección Institucional
            </div>
            <div className="mt-1.5 text-sm font-mono font-semibold text-zinc-900 dark:text-zinc-100 break-all">
              {config.alias}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Destino de Reenvío
            </div>
            <div className="mt-1.5 text-sm font-mono font-semibold text-emerald-700 dark:text-emerald-400 break-all">
              {config.destino}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Servicio DNS / Routing
            </div>
            <div className="mt-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {config.proveedor}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {activeAlertsCount} de 3 alertas habilitadas
            </div>
          </div>
        </div>
      </div>

      {/* Notices & Feedback */}
      {apiNotice && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center gap-2.5"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{apiNotice}</span>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Alerts Toggle List */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Alertas Automáticas por Correo
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Activa o desactiva cada regla de notificación hacia {config.destino}.
            </p>
          </div>
          {loading && (
            <span className="text-xs text-zinc-400 dark:text-zinc-500">Cargando...</span>
          )}
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {ALERTA_DEFINITIONS.map((alerta) => {
            const enabled = config.alertas[alerta.key];
            const isSavingThis = savingKey === alerta.key;
            return (
              <div
                key={alerta.key}
                className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {alerta.title}
                    </span>
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider border ${
                        enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {enabled ? 'Activa' : 'Pausada'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {alerta.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Alternar alerta ${alerta.title}`}
                  disabled={!canEdit || loading || Boolean(savingKey)}
                  onClick={() => handleToggleAlerta(alerta.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-600/30 ${
                    !canEdit || loading || Boolean(savingKey)
                      ? 'opacity-60 cursor-not-allowed'
                      : 'cursor-pointer'
                  } ${
                    enabled
                      ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500'
                      : 'bg-zinc-200 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700'
                  } ${isSavingThis ? 'animate-pulse' : ''}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
