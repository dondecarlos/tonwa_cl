export interface AsistenciaInput {
  espacio_id: string;
  persona_nombre: string;
  rut: string;
}

export interface AsistenciaRegistro extends AsistenciaInput {
  id: string;
  hora_entrada: Date;
  hora_salida: Date | null;
  cupo_usado: number;
  timestamp_creacion: Date;
}

export interface AsistenciaStats {
  total_registros: number;
  personas_activas: number;
  espacios_ocupados: number;
}
