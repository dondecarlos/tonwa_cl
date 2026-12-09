-- Seed adicional para mostrar semana completa (Lun=1 .. Dom=7) en Calendario y Salas
INSERT INTO profesores_horarios (espacio_id, profesor_nombre, dia_semana, hora_inicio, hora_fin, capacidad_clase, activo) VALUES
  (1, 'Prof. Rodrigo Silva', 1, '09:00', '10:30', 25, 1),
  (2, 'Prof. Camila Rojas', 1, '11:00', '12:30', 20, 1),
  (4, 'Prof. Diego Fuentes', 1, '17:00', '18:30', 14, 1),
  (3, 'Prof. Valentina Soto', 1, '19:00', '20:30', 25, 1),

  (2, 'Prof. Andrés Muñoz', 2, '08:00', '09:30', 20, 1),
  (1, 'Prof. Camila Rojas', 2, '10:30', '12:00', 25, 1),
  (3, 'Prof. Rodrigo Silva', 2, '15:00', '16:30', 25, 1),
  (4, 'Prof. Diego Fuentes', 2, '18:30', '20:00', 14, 1),

  (1, 'Prof. Valentina Soto', 3, '08:30', '10:00', 25, 1),
  (3, 'Prof. Andrés Muñoz', 3, '11:00', '12:30', 25, 1),
  (2, 'Prof. Camila Rojas', 3, '14:30', '16:00', 20, 1),
  (4, 'Prof. Diego Fuentes', 3, '18:00', '19:30', 14, 1),

  (2, 'Prof. Rodrigo Silva', 4, '09:00', '10:30', 20, 1),
  (1, 'Prof. Valentina Soto', 4, '12:00', '13:30', 25, 1),
  (3, 'Prof. Camila Rojas', 4, '16:00', '17:30', 25, 1),
  (4, 'Prof. Diego Fuentes', 4, '19:00', '20:30', 14, 1),

  (1, 'Prof. Andrés Muñoz', 5, '08:00', '09:30', 25, 1),
  (2, 'Prof. Valentina Soto', 5, '10:30', '12:00', 20, 1),
  (3, 'Prof. Rodrigo Silva', 5, '15:30', '17:00', 25, 1),
  (4, 'Prof. Diego Fuentes', 5, '18:00', '19:30', 14, 1),

  (1, 'Prof. Camila Rojas', 6, '09:00', '10:30', 25, 1),
  (4, 'Prof. Diego Fuentes', 6, '11:00', '12:30', 14, 1),
  (2, 'Prof. Andrés Muñoz', 6, '14:00', '15:30', 20, 1),
  (3, 'Prof. Valentina Soto', 6, '16:30', '18:00', 25, 1),

  (1, 'Prof. Rodrigo Silva', 7, '09:30', '11:00', 25, 1),
  (4, 'Prof. Diego Fuentes', 7, '11:30', '13:00', 14, 1),
  (2, 'Prof. Camila Rojas', 7, '15:00', '16:30', 20, 1);
