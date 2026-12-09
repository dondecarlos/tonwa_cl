-- Agregar columna jornada a dias_especiales ('dia_completo', 'manana', 'tarde')
ALTER TABLE dias_especiales ADD COLUMN jornada TEXT NOT NULL DEFAULT 'dia_completo';
