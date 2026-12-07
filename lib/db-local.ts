import Database from 'better-sqlite3';
import path from 'path';

let db: Database.Database | null = null;

export function getDatabase() {
  if (!db) {
    const dbPath = path.resolve(process.cwd(), 'tonwa.db');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
  }
  return db;
}

export interface Alumno {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  estado: string;
  createdAt: string;
}

export interface Asistencia {
  id: number;
  alumnoId: number;
  turnoId: number;
  estado: string;
  entrada: string | null;
  salida: string | null;
  notas: string | null;
}

export function buscarAlumnoPorRut(rut: string): Alumno | null {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM alumnos WHERE rut = ?');
  return stmt.get(rut) as Alumno | null;
}

export function crearAlumno(rut: string, nombre: string, edad: number): Alumno {
  const db = getDatabase();
  const stmt = db.prepare(
    'INSERT INTO alumnos (rut, nombre, edad, estado) VALUES (?, ?, ?, ?)'
  );
  stmt.run(rut, nombre, edad, 'activo');
  return buscarAlumnoPorRut(rut)!;
}

export function registrarAsistencia(
  alumnoId: number,
  turnoId: number,
  entrada: string
): Asistencia {
  const db = getDatabase();
  const stmt = db.prepare(
    'INSERT INTO asistencias (alumnoId, turnoId, estado, entrada) VALUES (?, ?, ?, ?)'
  );
  stmt.run(alumnoId, turnoId, 'presente', entrada);

  const result = db.prepare('SELECT * FROM asistencias WHERE alumnoId = ? AND turnoId = ? ORDER BY id DESC LIMIT 1')
    .get(alumnoId, turnoId) as Asistencia;
  return result;
}

export function obtenerAsistenciasPorTurno(turnoId: number): (Asistencia & { alumno: Alumno })[] {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT a.*, u.id as "alumno.id", u.rut as "alumno.rut", u.nombre as "alumno.nombre",
           u.edad as "alumno.edad", u.estado as "alumno.estado", u.createdAt as "alumno.createdAt"
    FROM asistencias a
    JOIN alumnos u ON a.alumnoId = u.id
    WHERE a.turnoId = ? AND a.estado = 'presente'
    ORDER BY a.entrada DESC
  `);
  const rows = stmt.all(turnoId) as any[];

  return rows.map(row => ({
    id: row.id,
    alumnoId: row.alumnoId,
    turnoId: row.turnoId,
    estado: row.estado,
    entrada: row.entrada,
    salida: row.salida,
    notas: row.notas,
    alumno: {
      id: row['alumno.id'],
      rut: row['alumno.rut'],
      nombre: row['alumno.nombre'],
      edad: row['alumno.edad'],
      estado: row['alumno.estado'],
      createdAt: row['alumno.createdAt'],
    }
  }));
}

export function eliminarAsistencia(asistenciaId: number): boolean {
  const db = getDatabase();
  const stmt = db.prepare('DELETE FROM asistencias WHERE id = ?');
  const result = stmt.run(asistenciaId);
  return result.changes > 0;
}

export function obtenerTurnoActual(): any {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM turnos
    WHERE fecha = DATE('now') AND horaInicio = '07:00'
    LIMIT 1
  `);
  return stmt.get();
}
