import type { AsistenciaInput, AsistenciaRegistro, AsistenciaStats } from '@/types/asistencia';
import { ValidationError, ConflictError } from '@/lib/api-errors';

const registrosEnMemoria: Map<string, AsistenciaRegistro> = new Map();

function generarId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function registrarEntrada(input: AsistenciaInput): Promise<AsistenciaRegistro> {
  if (!input.espacio_id?.trim()) {
    throw new ValidationError('espacio_id requerido');
  }
  if (!input.persona_nombre?.trim()) {
    throw new ValidationError('persona_nombre requerido');
  }
  if (!input.rut?.trim()) {
    throw new ValidationError('rut requerido');
  }

  const yaPresente = Array.from(registrosEnMemoria.values()).find(
    (r) => r.espacio_id === input.espacio_id && r.rut === input.rut && !r.hora_salida
  );
  if (yaPresente) {
    throw new ConflictError(`${input.persona_nombre} ya está registrado en ${input.espacio_id}`);
  }

  const registro: AsistenciaRegistro = {
    id: generarId(),
    espacio_id: input.espacio_id,
    persona_nombre: input.persona_nombre,
    rut: input.rut,
    hora_entrada: new Date(),
    hora_salida: null,
    cupo_usado: 1,
    timestamp_creacion: new Date(),
  };

  registrosEnMemoria.set(registro.id, registro);
  return registro;
}

export async function registrarSalida(id: string): Promise<AsistenciaRegistro> {
  const registro = registrosEnMemoria.get(id);
  if (!registro) {
    throw new ValidationError('Registro no encontrado');
  }
  if (registro.hora_salida) {
    throw new ValidationError('Registro ya cerrado');
  }

  registro.hora_salida = new Date();
  registrosEnMemoria.set(id, registro);
  return registro;
}

export async function listarAsistencia(espacio_id?: string): Promise<AsistenciaRegistro[]> {
  const todos = Array.from(registrosEnMemoria.values());
  if (espacio_id) {
    return todos.filter((r) => r.espacio_id === espacio_id);
  }
  return todos;
}

export async function obtenerStats(): Promise<AsistenciaStats> {
  const todos = Array.from(registrosEnMemoria.values());
  const activos = todos.filter((r) => !r.hora_salida);

  return {
    total_registros: todos.length,
    personas_activas: activos.length,
    espacios_ocupados: new Set(activos.map((r) => r.espacio_id)).size,
  };
}
