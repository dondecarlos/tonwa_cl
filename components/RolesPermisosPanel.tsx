'use client';

import { useCallback, useEffect, useState } from 'react';
import type { UserRole } from '@/lib/auth';
import {
  ALL_MODULES,
  getDefaultPermisosMatriz,
  isLockedAdminPermission,
  NAV_GROUPS,
  normalizePermisosResponse,
  serializeMatrizToArray,
  type MatrizPermisos,
  type NavSection,
  type PermisoModulo,
} from '@/lib/permisos';

interface RolesPermisosPanelProps {
  onPermisosUpdated?: (matriz: MatrizPermisos) => void;
}

const ROLE_COLUMNS: { key: UserRole; label: string; description: string }[] = [
  { key: 'usuario', label: 'Usuario', description: 'Acceso base y reservas' },
  { key: 'digitador', label: 'Digitador', description: 'Operación diaria de sala' },
  { key: 'administrador', label: 'Administrador', description: 'Control total del sistema' },
];

interface ToggleSwitchProps {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}

function ToggleSwitch({ checked, disabled = false, label, onChange }: ToggleSwitchProps) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onChange={onChange}
      className={`h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 transition ${
        disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'
      }`}
    />
  );
}

export default function RolesPermisosPanel({ onPermisosUpdated }: RolesPermisosPanelProps) {
  const [matriz, setMatriz] = useState<MatrizPermisos>(() => getDefaultPermisosMatriz());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  const fetchPermisos = useCallback(async (): Promise<{
    nextMatriz: MatrizPermisos;
    notice: string | null;
  }> => {
    try {
      const res = await fetch('/api/roles-permisos', { cache: 'no-store' });
      if (!res.ok) {
        return {
          nextMatriz: getDefaultPermisosMatriz(),
          notice:
            'Usando matriz predeterminada por rol (el endpoint /api/roles-permisos aún no responde datos guardados).',
        };
      }
      const data = await res.json();
      const { matriz: normalized } = normalizePermisosResponse(data, 'administrador');
      return {
        nextMatriz: normalized,
        notice: null,
      };
    } catch {
      return {
        nextMatriz: getDefaultPermisosMatriz(),
        notice: 'No se pudo conectar con /api/roles-permisos; mostrando valores por defecto.',
      };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPermisos().then(({ nextMatriz, notice }) => {
      if (!active) return;
      setMatriz(nextMatriz);
      setApiNotice(notice);
      setDirty(false);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchPermisos]);

  const handleBulkRole = (rol: UserRole, mode: 'all' | 'none') => {
    setMatriz((prev) => {
      const nextRol = { ...prev[rol] };
      for (const mod of ALL_MODULES) {
        if (isLockedAdminPermission(rol, mod)) {
          nextRol[mod] = { puede_ver: true, puede_editar: true };
        } else if (mode === 'all') {
          nextRol[mod] = { puede_ver: true, puede_editar: true };
        } else {
          nextRol[mod] = { puede_ver: false, puede_editar: false };
        }
      }
      return { ...prev, [rol]: nextRol };
    });
    setDirty(true);
    setFeedback(null);
  };

  const handleToggle = (rol: UserRole, modulo: NavSection, field: keyof PermisoModulo) => {
    if (isLockedAdminPermission(rol, modulo)) return;

    setMatriz((prev) => {
      const current = prev[rol][modulo] ?? { puede_ver: false, puede_editar: false };
      let next: PermisoModulo;

      if (field === 'puede_ver') {
        const nextVer = !current.puede_ver;
        next = {
          puede_ver: nextVer,
          puede_editar: nextVer ? current.puede_editar : false,
        };
      } else {
        const nextEditar = !current.puede_editar;
        next = {
          puede_ver: nextEditar ? true : current.puede_ver,
          puede_editar: nextEditar,
        };
      }

      return {
        ...prev,
        [rol]: {
          ...prev[rol],
          [modulo]: next,
        },
      };
    });
    setDirty(true);
    setFeedback(null);
  };

  const handleResetDefaults = () => {
    setMatriz(getDefaultPermisosMatriz());
    setDirty(true);
    setFeedback(null);
  };

  const handleGuardar = async () => {
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/roles-permisos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permisos: serializeMatrizToArray(matriz) }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string'
              ? data.error
              : `No se pudieron guardar los permisos (HTTP ${res.status}).`,
        });
        return;
      }

      const { matriz: savedMatriz } = data?.permisos
        ? normalizePermisosResponse(data, 'administrador')
        : { matriz };

      setMatriz(savedMatriz);
      setDirty(false);
      setApiNotice(null);
      setFeedback({
        type: 'success',
        message: 'Permisos guardados correctamente. El menú lateral se actualizó.',
      });
      onPermisosUpdated?.(savedMatriz);
    } catch {
      setFeedback({
        type: 'error',
        message: 'Error de conexión al guardar en /api/roles-permisos.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Matriz de Roles y Permisos ({ALL_MODULES.length} Módulos)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Configura la visibilidad y edición por rol. Los accesos críticos de Administrador en Usuarios y Roles y Permisos permanecen bloqueados para evitar auto-bloqueo.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={saving || loading}
            className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition cursor-pointer disabled:opacity-50"
          >
            Restablecer
          </button>
          <button
            type="button"
            onClick={handleGuardar}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs sm:text-sm font-medium transition cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <span>{saving ? 'Guardando...' : dirty ? 'Guardar Permisos *' : 'Guardar Permisos'}</span>
          </button>
        </div>
      </div>

      {/* Feedback / Notices */}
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

      {/* Matrix Table */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-5 py-3.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 w-[34%]">
                  Módulo del Sistema
                </th>
                {ROLE_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className="px-4 py-3.5 text-center text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 w-[22%]"
                  >
                    <div className="text-zinc-900 dark:text-zinc-100 font-semibold">
                      {col.label}
                    </div>
                    <div className="text-[10px] font-normal normal-case tracking-normal text-zinc-400 dark:text-zinc-500 mt-0.5">
                      {col.description}
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-1.5 normal-case tracking-normal">
                      <button
                        type="button"
                        onClick={() => handleBulkRole(col.key, 'all')}
                        className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer"
                      >
                        Marcar todo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkRole(col.key, 'none')}
                        className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition cursor-pointer"
                      >
                        Limpiar
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Cargando matriz de permisos...
                  </td>
                </tr>
              ) : (
                NAV_GROUPS.map((group) => (
                  <FragmentGroupRows
                    key={group.id}
                    groupLabel={group.label}
                    items={group.items}
                    matriz={matriz}
                    onToggle={handleToggle}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface FragmentGroupRowsProps {
  groupLabel: string;
  items: { id: NavSection; label: string }[];
  matriz: MatrizPermisos;
  onToggle: (rol: UserRole, modulo: NavSection, field: keyof PermisoModulo) => void;
}

function FragmentGroupRows({ groupLabel, items, matriz, onToggle }: FragmentGroupRowsProps) {
  return (
    <>
      <tr className="bg-zinc-50/80 dark:bg-zinc-950/40">
        <td
          colSpan={4}
          className="px-5 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-y border-zinc-200/70 dark:border-zinc-800/80"
        >
          {groupLabel}
        </td>
      </tr>
      {items.map((item) => (
        <tr key={item.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">
          <td className="px-5 py-3.5">
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {item.label}
            </div>
            <div className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
              {item.id}
            </div>
          </td>
          {ROLE_COLUMNS.map((col) => {
            const perm = matriz[col.key][item.id] ?? { puede_ver: false, puede_editar: false };
            const locked = isLockedAdminPermission(col.key, item.id);
            return (
              <td key={col.key} className="px-4 py-3.5">
                <div className="flex items-center justify-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 select-none">
                    <ToggleSwitch
                      checked={perm.puede_ver}
                      disabled={locked}
                      label={`${col.label} ver ${item.label}`}
                      onChange={() => onToggle(col.key, item.id, 'puede_ver')}
                    />
                    <span>Ver</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 select-none">
                    <ToggleSwitch
                      checked={perm.puede_editar}
                      disabled={locked}
                      label={`${col.label} editar ${item.label}`}
                      onChange={() => onToggle(col.key, item.id, 'puede_editar')}
                    />
                    <span>Editar</span>
                  </label>

                  {locked && (
                    <span
                      title="Permiso obligatorio para evitar auto-bloqueo"
                      className="text-emerald-600 dark:text-emerald-400 shrink-0"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                  )}
                </div>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
