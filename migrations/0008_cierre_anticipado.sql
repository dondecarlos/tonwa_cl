-- Agregar parámetro de cierre anticipado de ingreso antes del fin de turno
INSERT OR IGNORE INTO parametros (clave, valor, descripcion)
VALUES (
  'cierre_anticipado_min',
  '10',
  'Minutos de cierre anticipado antes del fin de turno'
);
