'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
  resendConfigurado: boolean;
  alertas: CorreoAlertasState;
  updated_at?: string | null;
}

interface CorreoRecibido {
  id: number;
  remitente: string;
  destinatario: string;
  asunto: string;
  cuerpo: string;
  leido: number;
  recibido_at: string | null;
}

function formatFechaHora(value: string | null): string {
  if (!value) return 'Fecha desconocida';
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value.trim())
    ? `${value.trim().replace(' ', 'T')}Z`
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-CL', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

const DEFAULT_CORREO_STATE: CorreoEstadoConfig = {
  alias: 'carlos@tonwa.cl',
  destino: 'cdiaz.sentra@gmail.com',
  proveedor: 'Cloudflare Email Routing',
  activo: true,
  resendConfigurado: false,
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

  const hasResendFlag =
    root.resend_configurado !== undefined || obj.resend_configurado !== undefined;

  return {
    alias: String(root.correo_sistema ?? root.alias ?? root.origen ?? 'carlos@tonwa.cl'),
    destino: String(root.correo_destino ?? root.destino ?? 'cdiaz.sentra@gmail.com'),
    proveedor: String(root.proveedor ?? 'Cloudflare Email Routing'),
    activo,
    resendConfigurado: hasResendFlag
      ? Boolean(root.resend_configurado ?? obj.resend_configurado)
      : false,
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
        setConfig((prev) => {
          const normalized = normalizeCorreoResponse(data);
          return {
            ...normalized,
            resendConfigurado:
              data.resend_configurado !== undefined
                ? normalized.resendConfigurado
                : prev.resendConfigurado,
          };
        });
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
  const [para, setPara] = useState('');
  const [asunto, setAsunto] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [sendingCompose, setSendingCompose] = useState(false);
  const [composeFeedback, setComposeFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const mensajeRef = useRef<HTMLTextAreaElement | null>(null);
  const [correos, setCorreos] = useState<CorreoRecibido[]>([]);
  const [sinLeer, setSinLeer] = useState(0);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [refreshingInbox, setRefreshingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchCorreosRecibidos = useCallback(async (): Promise<{
    correos: CorreoRecibido[];
    sinLeer: number;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/correos-recibidos', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          correos: [],
          sinLeer: 0,
          error:
            typeof data?.error === 'string'
              ? data.error
              : `No se pudo cargar la bandeja de entrada (HTTP ${res.status}).`,
        };
      }

      const list: CorreoRecibido[] = Array.isArray(data?.correos) ? data.correos : [];
      const unreadCount =
        typeof data?.sin_leer === 'number'
          ? data.sin_leer
          : list.filter((c) => Number(c.leido) === 0).length;

      return { correos: list, sinLeer: unreadCount, error: null };
    } catch {
      return {
        correos: [],
        sinLeer: 0,
        error: 'Error de conexión al consultar /api/correos-recibidos.',
      };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchCorreosRecibidos().then((result) => {
      if (!active) return;
      if (result.error) {
        setInboxError(result.error);
      } else {
        setCorreos(result.correos);
        setSinLeer(result.sinLeer);
        setInboxError(null);
      }
      setLoadingInbox(false);
    });
    return () => {
      active = false;
    };
  }, [fetchCorreosRecibidos]);

  const handleRefreshInbox = async () => {
    if (loadingInbox || refreshingInbox) return;
    setRefreshingInbox(true);
    setInboxError(null);
    const result = await fetchCorreosRecibidos();
    if (result.error) {
      setInboxError(result.error);
    } else {
      setCorreos(result.correos);
      setSinLeer(result.sinLeer);
    }
    setRefreshingInbox(false);
  };

  const handleToggleCorreo = async (correo: CorreoRecibido) => {
    const isOpening = expandedId !== correo.id;
    setExpandedId(isOpening ? correo.id : null);

    if (!isOpening || !canEdit || Number(correo.leido) !== 0) {
      return;
    }

    setCorreos((prev) =>
      prev.map((item) => (item.id === correo.id ? { ...item, leido: 1 } : item))
    );
    setSinLeer((prev) => Math.max(0, prev - 1));

    try {
      const res = await fetch('/api/correos-recibidos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: correo.id, leido: 1 }),
      });
      if (!res.ok) {
        setCorreos((prev) =>
          prev.map((item) => (item.id === correo.id ? { ...item, leido: 0 } : item))
        );
        setSinLeer((prev) => prev + 1);
      }
    } catch {
      setCorreos((prev) =>
        prev.map((item) => (item.id === correo.id ? { ...item, leido: 0 } : item))
      );
      setSinLeer((prev) => prev + 1);
    }
  };

  const handleEliminarCorreo = async (correo: CorreoRecibido) => {
    if (!canEdit || deletingId !== null) return;
    setDeletingId(correo.id);
    setInboxError(null);

    try {
      const res = await fetch(`/api/correos-recibidos?id=${correo.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInboxError(
          typeof data?.error === 'string'
            ? data.error
            : `No se pudo eliminar el correo (HTTP ${res.status}).`
        );
        return;
      }

      setCorreos((prev) => prev.filter((item) => item.id !== correo.id));
      if (Number(correo.leido) === 0) {
        setSinLeer((prev) => Math.max(0, prev - 1));
      }
      if (expandedId === correo.id) {
        setExpandedId(null);
      }
    } catch {
      setInboxError('Error de conexión al eliminar el correo.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleEnviarCorreo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEdit || sendingCompose) return;

    const toTrimmed = para.trim();
    const subjectTrimmed = asunto.trim();
    const messageTrimmed = mensaje.trim();

    if (!toTrimmed || !subjectTrimmed || !messageTrimmed) {
      setComposeFeedback({
        type: 'error',
        message: 'Completa los campos Para, Asunto y Mensaje antes de enviar.',
      });
      return;
    }

    setSendingCompose(true);
    setComposeFeedback(null);

    try {
      const res = await fetch('/api/correo-estado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          para: toTrimmed,
          asunto: subjectTrimmed,
          mensaje: messageTrimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setComposeFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string'
              ? data.error
              : `No se pudo enviar el correo (HTTP ${res.status}).`,
        });
        return;
      }

      setComposeFeedback({
        type: 'success',
        message:
          typeof data?.message === 'string'
            ? data.message
            : `Correo enviado correctamente a ${toTrimmed}.`,
      });
      setPara('');
      setAsunto('');
      setMensaje('');
    } catch {
      setComposeFeedback({
        type: 'error',
        message: 'Error de conexión al enviar el correo.',
      });
    } finally {
      setSendingCompose(false);
    }
  };

  const handleResponder = (correo: CorreoRecibido) => {
    if (!canEdit) return;
    const rawAsunto = (correo.asunto || '').trim();
    const nextAsunto = rawAsunto
      ? /^re:\s*/i.test(rawAsunto)
        ? rawAsunto
        : `Re: ${rawAsunto}`
      : 'Re: ';

    setPara(correo.remitente);
    setAsunto(nextAsunto);
    setComposeFeedback(null);
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    mensajeRef.current?.focus({ preventScroll: true });
  };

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

      {/* Composer: carlos@tonwa.cl */}
      {canEdit && (
        <div
          ref={composerRef}
          className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs scroll-mt-4"
        >
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Redactar Correo (<span className="font-mono">carlos@tonwa.cl</span>)
              </h3>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border self-start sm:self-auto ${
                config.resendConfigurado
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                  : 'bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  config.resendConfigurado ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span>
                {config.resendConfigurado
                  ? 'Resend activo'
                  : 'Modo Cloudflare · solo envío a cdiaz.sentra@gmail.com hasta configurar RESEND_API_KEY'}
              </span>
            </span>
          </div>

          <form onSubmit={(e) => void handleEnviarCorreo(e)} className="p-5 space-y-4">
            {composeFeedback && (
              <div
                role="alert"
                className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
                  composeFeedback.type === 'error'
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <span>{composeFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setComposeFeedback(null)}
                  className="text-xs underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="compose-para"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Para
                </label>
                <input
                  id="compose-para"
                  type="email"
                  value={para}
                  onChange={(e) => setPara(e.target.value)}
                  placeholder="destinatario@ejemplo.cl"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-950/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
                />
              </div>

              <div>
                <label
                  htmlFor="compose-asunto"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Asunto
                </label>
                <input
                  id="compose-asunto"
                  type="text"
                  value={asunto}
                  onChange={(e) => setAsunto(e.target.value)}
                  placeholder="Asunto del correo"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-950/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="compose-mensaje"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Mensaje
              </label>
              <textarea
                ref={mensajeRef}
                id="compose-mensaje"
                rows={4}
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
                placeholder="Escribe tu mensaje desde carlos@tonwa.cl..."
                required
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-950/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition resize-y"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={sendingCompose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
              >
                <svg
                  className="w-3.5 h-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
                <span>{sendingCompose ? 'Enviando...' : 'Enviar correo'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inbox: carlos@tonwa.cl */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Bandeja de Entrada (<span className="font-mono">carlos@tonwa.cl</span>)
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border tabular-nums ${
                sinLeer > 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
              }`}
            >
              {sinLeer > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              <span>{sinLeer} sin leer</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleRefreshInbox()}
            disabled={loadingInbox || refreshingInbox}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-800/70 dark:hover:bg-zinc-800 disabled:opacity-50 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition self-start sm:self-auto cursor-pointer"
          >
            <svg
              className={`w-4 h-4 ${refreshingInbox ? 'animate-spin' : ''}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            <span>{refreshingInbox ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>

        {inboxError && (
          <div
            role="alert"
            className="mx-5 mt-4 px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium"
          >
            {inboxError}
          </div>
        )}

        {loadingInbox ? (
          <div className="px-5 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Cargando bandeja de entrada...
          </div>
        ) : correos.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 dark:text-zinc-400 mx-auto">
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
                <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
              </svg>
            </div>
            <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
              No hay correos recibidos
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Los mensajes enviados a <span className="font-mono">carlos@tonwa.cl</span> aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {correos.map((correo) => {
              const unread = Number(correo.leido) === 0;
              const isExpanded = expandedId === correo.id;
              const isDeleting = deletingId === correo.id;

              return (
                <div
                  key={correo.id}
                  className="transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                >
                  <div className="flex items-center gap-2 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleCorreo(correo)}
                      aria-expanded={isExpanded}
                      className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          aria-label={unread ? 'Correo sin leer' : 'Correo leído'}
                          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                            unread ? 'bg-emerald-500' : 'bg-transparent'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-xs sm:text-sm truncate ${
                                unread
                                  ? 'font-semibold text-zinc-900 dark:text-zinc-50'
                                  : 'font-medium text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {correo.asunto || '(Sin asunto)'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono">
                            {correo.remitente}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums hidden sm:inline">
                          {formatFechaHora(correo.recibido_at)}
                        </span>
                        <svg
                          className={`w-4 h-4 text-zinc-400 dark:text-zinc-500 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.75}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </div>
                    </button>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => void handleEliminarCorreo(correo)}
                        disabled={deletingId !== null}
                        aria-label={`Eliminar correo ${correo.asunto || correo.id}`}
                        title="Eliminar correo"
                        className="p-1.5 rounded-lg border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 text-zinc-400 hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition shrink-0 cursor-pointer"
                      >
                        <svg
                          className={`w-4 h-4 ${isDeleting ? 'animate-pulse' : ''}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.75}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="px-5 pb-4 pt-1 sm:pl-10">
                      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/70 dark:border-zinc-800 pb-2">
                          <span className="font-mono break-all">
                            De: <strong className="font-medium text-zinc-700 dark:text-zinc-300">{correo.remitente}</strong> → Para:{' '}
                            <strong className="font-medium text-zinc-700 dark:text-zinc-300">{correo.destinatario}</strong>
                          </span>
                          <span className="tabular-nums sm:hidden">
                            {formatFechaHora(correo.recibido_at)}
                          </span>
                        </div>
                        <pre className="whitespace-pre-wrap break-words font-sans text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          {correo.cuerpo || '(Mensaje sin contenido)'}
                        </pre>
                        {canEdit && (
                          <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleResponder(correo)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
                            >
                              <svg
                                className="w-3.5 h-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.75}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polyline points="9 17 4 12 9 7" />
                                <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                              </svg>
                              <span>Responder</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
