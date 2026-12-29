export type NivelAlertaAcceso = 'verde' | 'amarillo' | 'rojo';

interface AlumnoConSemaforo {
  nivelAlerta?: NivelAlertaAcceso | null;
  suspendidoHasta?: string | null;
}

/**
 * Un alumno en `rojo` (suspendido) no puede ingresar a la sala. Si tiene fecha
 * `suspendido_hasta` (YYYY-MM-DD) y ya venció respecto de `fechaChile`, el bloqueo termina.
 */
export function accesoBloqueadoPorSemaforo(alumno: AlumnoConSemaforo, fechaChile: string): boolean {
  if (alumno.nivelAlerta !== 'rojo') return false;
  const hasta = alumno.suspendidoHasta?.trim();
  if (!hasta) return true;
  return hasta >= fechaChile;
}
