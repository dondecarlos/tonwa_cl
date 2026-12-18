'use client';

import { useCallback, useEffect, useState } from 'react';
import type { UserRole } from '@/lib/auth';

interface PublicUsuario {
  id: number;
  usuario: string;
  nombre: string;
  rol: UserRole;
  activo: number;
  created_at: string | null;
}

const ROLE_BADGE: Record<UserRole, string> = {
  administrador: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/70',
  digitador: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  usuario: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
};

export default function UsuariosPanel() {
  const [usuarios, setUsuarios] = useState<PublicUsuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const [usuario, setUsuario] = useState('');
  const [nombre, setNombre] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState<UserRole>('digitador');
  const [submitting, setSubmitting] = useState(false);

  // Modal de edición de usuario
  const [editingUser, setEditingUser] = useState<PublicUsuario | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editRol, setEditRol] = useState<UserRole>('digitador');
  const [editActivo, setEditActivo] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const cargarUsuarios = useCallback(async () => {
    try {
      const res = await fetch('/api/usuarios', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudieron cargar los usuarios' });
        return;
      }
      if (Array.isArray(data.usuarios)) {
        setUsuarios(data.usuarios);
      }
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al cargar usuarios' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts the initial user request; state is updated after the response.
    cargarUsuarios();
  }, [cargarUsuarios]);

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario, nombre, password, rol }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo crear el usuario' });
        setSubmitting(false);
        return;
      }

      setUsuario('');
      setNombre('');
      setPassword('');
      setRol('digitador');
      setFeedback({ type: 'success', message: 'Usuario creado correctamente' });
      await cargarUsuarios();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al crear usuario' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActivo = async (u: PublicUsuario) => {
    const nuevoActivo = u.activo !== 0 ? 0 : 1;
    setFeedback(null);
    try {
      const res = await fetch(`/api/usuarios/${u.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: u.nombre,
          rol: u.rol,
          activo: nuevoActivo,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data?.error || 'No se pudo cambiar el estado de la cuenta',
        });
        return;
      }
      setFeedback({
        type: 'success',
        message: `Cuenta @${u.usuario} ${nuevoActivo ? 'habilitada' : 'deshabilitada'} correctamente.`,
      });
      await cargarUsuarios();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al actualizar estado de la cuenta' });
    }
  };

  const abrirModalEditar = (u: PublicUsuario) => {
    setEditingUser(u);
    setEditNombre(u.nombre);
    setEditRol(u.rol);
    setEditActivo(u.activo !== 0);
    setEditPassword('');
  };

  const handleGuardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        nombre: editNombre.trim(),
        rol: editRol,
        activo: editActivo ? 1 : 0,
      };
      if (editPassword.length > 0) {
        payload.password = editPassword;
      }

      const res = await fetch(`/api/usuarios/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo actualizar el usuario' });
        setSavingEdit(false);
        return;
      }

      setEditingUser(null);
      setFeedback({ type: 'success', message: `Usuario @${editingUser.usuario} actualizado` });
      await cargarUsuarios();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al actualizar usuario' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleEliminar = async (u: PublicUsuario) => {
    const confirmed = window.confirm(`¿Eliminar la cuenta @${u.usuario} (${u.nombre})?`);
    if (!confirmed) return;

    setFeedback(null);
    try {
      const res = await fetch(`/api/usuarios/${u.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar el usuario' });
        return;
      }
      setFeedback({ type: 'success', message: `Usuario @${u.usuario} eliminado` });
      await cargarUsuarios();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar usuario' });
    }
  };

  return (
    <div className="space-y-6">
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
            className="text-xs underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Crear usuario */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight mb-4">
          Crear Cuenta de Usuario
        </h2>
        <form onSubmit={handleCrear} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-3">
            <label htmlFor="new-user" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Usuario *
            </label>
            <input
              id="new-user"
              type="text"
              required
              minLength={3}
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              placeholder="ej: jrojas"
              className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="new-name" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Nombre Completo *
            </label>
            <input
              id="new-name"
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="ej: Javiera Rojas"
              className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="new-pass" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Contraseña *
            </label>
            <input
              id="new-pass"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mín. 6 chars"
              className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="new-role" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Perfil / Rol *
            </label>
            <select
              id="new-role"
              value={rol}
              onChange={(e) => setRol(e.target.value as UserRole)}
              className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="usuario">Usuario (solo lectura)</option>
              <option value="digitador">Digitador</option>
              <option value="administrador">Administrador</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium py-2 px-4 rounded-lg transition text-sm cursor-pointer"
            >
              {submitting ? 'Creando...' : 'Crear Cuenta'}
            </button>
          </div>
        </form>
      </div>

      {/* Lista de usuarios */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            Usuarios Registrados
          </h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5 tabular-nums">
            {usuarios.length} cuentas en base de datos (+ cuenta raíz de entorno)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Usuario
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Nombre
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Rol
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Estado
                </th>
                <th className="px-5 py-3 text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Cargando usuarios...
                  </td>
                </tr>
              ) : usuarios.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No hay usuarios registrados en la tabla.
                  </td>
                </tr>
              ) : (
                usuarios.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                    <td className="px-5 py-3.5 text-sm font-mono text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      @{u.usuario}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {u.nombre}
                    </td>
                    <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border ${ROLE_BADGE[u.rol]}`}
                      >
                        {u.rol}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          u.activo !== 0
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/70'
                            : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.activo !== 0 ? 'bg-emerald-500' : 'bg-red-500'
                          }`}
                        />
                        {u.activo !== 0 ? 'Habilitada' : 'Deshabilitada'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleActivo(u)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium text-xs transition cursor-pointer ${
                          u.activo !== 0
                            ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70'
                            : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/70'
                        }`}
                      >
                        {u.activo !== 0 ? 'Deshabilitar' : 'Habilitar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirModalEditar(u)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-medium text-xs transition cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        <span>Modificar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminar(u)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 font-medium text-xs transition cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                        <span>Eliminar</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Edición de Usuario */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-edit-user-title"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 id="modal-edit-user-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Modificar Usuario — <span className="font-mono">@{editingUser.usuario}</span>
            </h3>

            <form onSubmit={handleGuardarEdicion} className="mt-5 space-y-4">
              <div>
                <label htmlFor="edit-user-name" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Nombre Completo *
                </label>
                <input
                  id="edit-user-name"
                  type="text"
                  required
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="edit-user-role" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Perfil / Rol *
                </label>
                <select
                  id="edit-user-role"
                  value={editRol}
                  onChange={(e) => setEditRol(e.target.value as UserRole)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  <option value="usuario">Usuario (solo lectura)</option>
                  <option value="digitador">Digitador</option>
                  <option value="administrador">Administrador</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="edit-user-active"
                  type="checkbox"
                  checked={editActivo}
                  onChange={(e) => setEditActivo(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="edit-user-active" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Cuenta activa
                </label>
              </div>

              <div>
                <label htmlFor="edit-user-pass" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Nueva Contraseña (opcional)
                </label>
                <input
                  id="edit-user-pass"
                  type="password"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Dejar en blanco para mantener actual"
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50 transition cursor-pointer"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
