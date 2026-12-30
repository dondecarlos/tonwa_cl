import assert from 'node:assert/strict';
import { accesoBloqueadoPorSemaforo } from '../../lib/semaforo-acceso';

const HOY = '2026-12-29';

// Verde y amarillo nunca bloquean.
assert.equal(accesoBloqueadoPorSemaforo({ nivelAlerta: 'verde' }, HOY), false);
assert.equal(accesoBloqueadoPorSemaforo({ nivelAlerta: 'amarillo', suspendidoHasta: '2030-01-01' }, HOY), false);
// Rojo sin fecha: suspensión indefinida.
assert.equal(accesoBloqueadoPorSemaforo({ nivelAlerta: 'rojo', suspendidoHasta: null }, HOY), true);
// Rojo con fecha futura o igual a hoy: bloquea.
assert.equal(accesoBloqueadoPorSemaforo({ nivelAlerta: 'rojo', suspendidoHasta: '2027-01-15' }, HOY), true);
assert.equal(accesoBloqueadoPorSemaforo({ nivelAlerta: 'rojo', suspendidoHasta: HOY }, HOY), true);
// Rojo con fecha pasada: suspensión vencida.
assert.equal(accesoBloqueadoPorSemaforo({ nivelAlerta: 'rojo', suspendidoHasta: '2026-12-28' }, HOY), false);
// Sin datos de semáforo (memoria o registros antiguos): no bloquea.
assert.equal(accesoBloqueadoPorSemaforo({}, HOY), false);
console.log('semaforo-acceso: OK');
