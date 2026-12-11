'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import { ValidationError } from '@/lib/api-errors';

interface IngresoRapidoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: { espacio_id: string; persona_nombre: string; rut: string }) => Promise<void>;
}

export default function IngresoRapidoModal({ isOpen, onClose, onSubmit }: IngresoRapidoModalProps) {
  const [formData, setFormData] = useState({ espacio_id: '', persona_nombre: '', rut: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onSubmit(formData);
      setFormData({ espacio_id: '', persona_nombre: '', rut: '' });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al registrar entrada');
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-900 rounded-lg p-6 max-w-sm w-full">
        <h3 className="text-lg font-semibold mb-4">Ingreso Rápido</h3>
        {error && <div className="bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 p-2 rounded mb-4 text-sm">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Espacio</label>
            <input
              type="text"
              required
              value={formData.espacio_id}
              onChange={(e) => setFormData({ ...formData, espacio_id: e.target.value })}
              className="w-full px-3 py-2 border rounded bg-background"
              placeholder="Ej: Sala1"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Nombre</label>
            <input
              type="text"
              required
              value={formData.persona_nombre}
              onChange={(e) => setFormData({ ...formData, persona_nombre: e.target.value })}
              className="w-full px-3 py-2 border rounded bg-background"
              placeholder="Ej: Juan Pérez"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">RUT</label>
            <input
              type="text"
              required
              value={formData.rut}
              onChange={(e) => setFormData({ ...formData, rut: e.target.value })}
              className="w-full px-3 py-2 border rounded bg-background"
              placeholder="Ej: 12345678-9"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button disabled={loading}>
              {loading ? 'Registrando...' : 'Registrar Entrada'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
