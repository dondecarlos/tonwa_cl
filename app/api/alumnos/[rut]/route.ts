import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync, schema } from '@/lib/db';
import { limpiarRut } from '@/lib/rut';
import {
  buscarAlumnoPorRut,
  ensureAlumnosSemaforoColumns,
  ensureAlumnosSexoColumn,
  normalizarNivelAlerta,
  normalizarSexo,
  type NivelAlertaAcceso,
} from '@/lib/db-local';

const ESTADOS_VALIDOS = new Set(['activo', 'inactivo']);
const NIVELES_ALERTA_VALIDOS = new Set<NivelAlertaAcceso>(['verde', 'amarillo', 'rojo']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ rut: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol digitador o administrador' },
        { status: 403 }
      );
    }

    const { rut } = await params;
    const rutLimpio = limpiarRut(decodeURIComponent(rut));
    const alumno = await buscarAlumnoPorRut(rutLimpio);

    if (!alumno) {
      return NextResponse.json({ error: 'Alumno no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ success: true, alumno }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ rut: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol digitador o administrador' },
        { status: 403 }
      );
    }

    const { rut } = await params;
    let decodedRut: string;
    try {
      decodedRut = decodeURIComponent(rut);
    } catch {
      return NextResponse.json({ error: 'RUT inválido' }, { status: 400 });
    }

    const rutLimpio = limpiarRut(decodedRut);
    if (!rutLimpio) {
      return NextResponse.json({ error: 'RUT inválido' }, { status: 400 });
    }

    let body: Record<string, unknown> | null = null;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Cuerpo JSON inválido' }, { status: 400 });
    }

    const updates: {
      nombre?: string;
      edad?: number;
      sexo?: 'H' | 'M' | null;
      estado?: 'activo' | 'inactivo';
      nivelAlerta?: NivelAlertaAcceso;
      suspendidoHasta?: string | null;
      observaciones?: string | null;
    } = {};

    if (body?.nombre !== undefined) {
      if (typeof body.nombre !== 'string' || !body.nombre.trim()) {
        return NextResponse.json(
          { error: 'nombre inválido. Debe ser un texto no vacío' },
          { status: 400 }
        );
      }
      updates.nombre = body.nombre.trim();
    }

    if (body?.edad !== undefined) {
      const rawEdad = body.edad;
      const parsedEdad =
        typeof rawEdad === 'number'
          ? rawEdad
          : typeof rawEdad === 'string' && rawEdad.trim() !== ''
          ? Number(rawEdad)
          : NaN;
      if (!Number.isInteger(parsedEdad) || parsedEdad < 16 || parsedEdad > 120) {
        return NextResponse.json(
          { error: 'edad inválida (debe ser un entero entre 16 y 120)' },
          { status: 400 }
        );
      }
      updates.edad = parsedEdad;
    }

    if (body?.sexo !== undefined) {
      const rawSexo = body.sexo;
      const normalizedSexo = rawSexo === '' ? null : rawSexo;
      if (normalizedSexo !== null && normalizedSexo !== 'H' && normalizedSexo !== 'M') {
        return NextResponse.json(
          { error: "sexo inválido. Valores permitidos: 'H', 'M' o null" },
          { status: 400 }
        );
      }
      updates.sexo = normalizedSexo;
    }

    if (body?.estado !== undefined) {
      if (typeof body.estado !== 'string' || !ESTADOS_VALIDOS.has(body.estado)) {
        return NextResponse.json(
          { error: 'estado inválido. Valores permitidos: activo, inactivo' },
          { status: 400 }
        );
      }
      updates.estado = body.estado as 'activo' | 'inactivo';
    }

    const rawNivelAlerta = body?.nivel_alerta ?? body?.nivelAlerta;
    if (rawNivelAlerta !== undefined) {
      if (
        typeof rawNivelAlerta !== 'string' ||
        !NIVELES_ALERTA_VALIDOS.has(rawNivelAlerta as NivelAlertaAcceso)
      ) {
        return NextResponse.json(
          { error: 'nivel_alerta inválido. Valores permitidos: verde, amarillo, rojo' },
          { status: 400 }
        );
      }
      updates.nivelAlerta = rawNivelAlerta as NivelAlertaAcceso;
    }

    const rawSuspendidoHasta =
      body?.suspendido_hasta !== undefined ? body.suspendido_hasta : body?.suspendidoHasta;
    if (rawSuspendidoHasta !== undefined) {
      if (rawSuspendidoHasta === null || rawSuspendidoHasta === '') {
        updates.suspendidoHasta = null;
      } else if (typeof rawSuspendidoHasta === 'string' && ISO_DATE_RE.test(rawSuspendidoHasta.trim())) {
        updates.suspendidoHasta = rawSuspendidoHasta.trim();
      } else {
        return NextResponse.json(
          { error: 'suspendido_hasta inválido. Usar formato YYYY-MM-DD o null' },
          { status: 400 }
        );
      }
    }

    if (body?.observaciones !== undefined) {
      if (body.observaciones === null || body.observaciones === '') {
        updates.observaciones = null;
      } else if (typeof body.observaciones === 'string') {
        const trimmed = body.observaciones.trim();
        if (trimmed.length > 1000) {
          return NextResponse.json(
            { error: 'observaciones no puede exceder 1000 caracteres' },
            { status: 400 }
          );
        }
        updates.observaciones = trimmed || null;
      } else {
        return NextResponse.json(
          { error: 'observaciones inválidas. Debe ser texto o null' },
          { status: 400 }
        );
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        {
          error:
            'Debe proporcionar al menos un campo para actualizar (nombre, edad, sexo, estado, nivel_alerta, suspendido_hasta, observaciones)',
        },
        { status: 400 }
      );
    }

    const db = await getDbAsync();
    await Promise.all([ensureAlumnosSexoColumn(db), ensureAlumnosSemaforoColumns(db)]);
    const existing = await db
      .select({ id: schema.alumnos.id })
      .from(schema.alumnos)
      .where(eq(schema.alumnos.rut, rutLimpio))
      .limit(1);

    if (!existing[0]) {
      return NextResponse.json({ error: 'Alumno no encontrado' }, { status: 404 });
    }

    await db
      .update(schema.alumnos)
      .set({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.alumnos.rut, rutLimpio));

    const updatedRows = await db
      .select({
        id: schema.alumnos.id,
        rut: schema.alumnos.rut,
        nombre: schema.alumnos.nombre,
        edad: schema.alumnos.edad,
        sexo: schema.alumnos.sexo,
        estado: schema.alumnos.estado,
        nivelAlerta: schema.alumnos.nivelAlerta,
        suspendidoHasta: schema.alumnos.suspendidoHasta,
        observaciones: schema.alumnos.observaciones,
        createdAt: schema.alumnos.createdAt,
        updatedAt: schema.alumnos.updatedAt,
      })
      .from(schema.alumnos)
      .where(eq(schema.alumnos.rut, rutLimpio))
      .limit(1);

    const row = updatedRows[0];
    const alumno = {
      id: row.id,
      rut: row.rut,
      nombre: row.nombre,
      edad: row.edad,
      sexo: normalizarSexo(row.sexo),
      estado: row.estado ?? 'activo',
      nivel_alerta: normalizarNivelAlerta(row.nivelAlerta),
      suspendido_hasta: row.suspendidoHasta ?? null,
      observaciones: row.observaciones ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };

    return NextResponse.json({ success: true, alumno }, { status: 200 });
  } catch (error) {
    console.error('Error en PUT /api/alumnos/[rut]:', error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export const PATCH = PUT;

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ rut: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol digitador o administrador' },
        { status: 403 }
      );
    }

    const { rut } = await params;
    let decodedRut: string;
    try {
      decodedRut = decodeURIComponent(rut);
    } catch {
      return NextResponse.json({ error: 'RUT inválido' }, { status: 400 });
    }

    const rutLimpio = limpiarRut(decodedRut);
    if (!rutLimpio) {
      return NextResponse.json({ error: 'RUT inválido' }, { status: 400 });
    }

    const db = await getDbAsync();
    const existing = await db
      .select({ id: schema.alumnos.id, rut: schema.alumnos.rut })
      .from(schema.alumnos)
      .where(eq(schema.alumnos.rut, rutLimpio))
      .limit(1);

    if (!existing[0]) {
      return NextResponse.json({ error: 'Alumno no encontrado' }, { status: 404 });
    }

    const alumnoId = existing[0].id;
    await db.delete(schema.asistencias).where(eq(schema.asistencias.alumnoId, alumnoId));
    await db.delete(schema.alumnos).where(eq(schema.alumnos.id, alumnoId));

    return NextResponse.json(
      { success: true, deletedId: alumnoId, rut: existing[0].rut },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error en DELETE /api/alumnos/[rut]:', error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
