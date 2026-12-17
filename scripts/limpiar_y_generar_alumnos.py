#!/usr/bin/env python3
"""
Pipeline de limpieza, deduplicación por RUT y generación de seed SQL
para la tabla `alumnos` desde `Consolidado_2026.xlsx` (hoja `Datos`).

Alineado con:
  - lib/schema.ts (tabla `alumnos`: rut, nombre, edad, estado)
  - lib/rut.ts (formato XXXXXXX-X / XXXXXXXX-X sin puntos, con guión, K mayúscula, Módulo 11)
"""

from __future__ import annotations

import csv
import datetime as dt
import json
import os
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import openpyxl

EXCEL_PATH = Path("/Users/carlos.diaz/Desktop/DatosTonwa/PLANILLAS 2026/Consolidado_2026.xlsx")
SHEET_NAME = "Datos"
OUTPUT_DIR = Path(__file__).resolve().parent / "output"
BATCH_SIZE = 50
DEFAULT_EDAD = 18
MIN_EDAD = 10
MAX_EDAD = 110

LOWERCASE_CONNECTORS = {"de", "del", "la", "las", "los", "y"}

# Puntuación basura frecuente en planillas digitadas manualmente
_PUNCT_TO_SPACE_RE = re.compile(r"[,;|/\\_\*\(\)\[\]!\?\"'`~]+")
_MULTI_SPACE_RE = re.compile(r"\s+")
_RUT_CON_GUION_RE = re.compile(r"^(\d{7,8})-([\dK])$")
_RUT_SIN_GUION_RE = re.compile(r"^(\d{7,8})([\dK])$")
_EMBEDDED_RUT_RE = re.compile(r"\d{1,2}(?:\.\d{3}){2}-?[\dkK]|\b\d{7,8}-?[\dkK]\b")


def calcular_dv_modulo11(numeros: str) -> str:
    """Calcula el dígito verificador chileno (Módulo 11, secuencia 2..7), idéntico a lib/rut.ts."""
    suma = 0
    multiplicador = 2
    for ch in reversed(numeros):
        suma += int(ch) * multiplicador
        multiplicador = 2 if multiplicador == 7 else multiplicador + 1
    resto = 11 - (suma % 11)
    if resto == 11:
        return "0"
    if resto == 10:
        return "K"
    return str(resto)


def normalizar_y_validar_rut(raw_rut: Any) -> tuple[bool, str | None, str | None, str]:
    """
    Normaliza y valida un RUT según lib/rut.ts.

    Retorna: (es_valido, rut_normalizado, motivo_invalido, detalle)
      - motivo_invalido es None si es_valido == True; si no, uno de:
        'rut_vacio' | 'formato_invalido' | 'dv_invalido'
    """
    if raw_rut is None:
        return False, None, "rut_vacio", "celda_vacia"

    if isinstance(raw_rut, bool):
        return False, None, "formato_invalido", f"tipo_booleano:{raw_rut}"

    if isinstance(raw_rut, int):
        limpio = str(raw_rut)
        tenia_guion = False
    elif isinstance(raw_rut, float):
        if raw_rut != raw_rut:  # NaN
            return False, None, "rut_vacio", "nan"
        if raw_rut.is_integer():
            limpio = str(int(raw_rut))
            tenia_guion = False
        else:
            limpio = str(raw_rut).replace(".", "").replace(" ", "").upper().strip()
            return False, None, "formato_invalido", f"float_no_entero:{raw_rut}"
    else:
        raw_str = str(raw_rut).strip()
        if not raw_str:
            return False, None, "rut_vacio", "cadena_vacia"
        # Limpiar puntos y espacios exactamente como lib/rut.ts
        limpio = re.sub(r"[\.\s]+", "", raw_str).upper()
        if not limpio:
            return False, None, "rut_vacio", "solo_puntos_o_espacios"
        tenia_guion = "-" in limpio

    if limpio in {"#N/A", "#VALUE!", "#REF!", "#NAME?", "N/A", "NA", "SD", "S/D", "SINRUT"}:
        return False, None, "formato_invalido", f"marcador_faltante:{limpio}"

    if tenia_guion:
        match = _RUT_CON_GUION_RE.match(limpio)
        if not match:
            return False, None, "formato_invalido", "formato_corrupto_con_guion"
        numeros, dv = match.groups()
    else:
        match = _RUT_SIN_GUION_RE.match(limpio)
        if not match:
            if limpio.isdigit() and len(limpio) < 8:
                return False, None, "formato_invalido", "rut_incompleto_corto"
            if limpio.isdigit() and len(limpio) > 9:
                return False, None, "formato_invalido", "rut_excede_largo"
            return False, None, "formato_invalido", "formato_corrupto_sin_guion"
        numeros, dv = match.groups()

    dv_esperado = calcular_dv_modulo11(numeros)
    if dv != dv_esperado:
        return False, None, "dv_invalido", f"dv_esperado:{dv_esperado}_recibido:{dv}"

    return True, f"{numeros}-{dv}", None, "ok"


def limpiar_nombre(raw_nombre: Any) -> str:
    """
    Limpia espacios múltiples, puntuación basura y aplica Title Case español
    (manteniendo 'de', 'del', 'la', 'las', 'los', 'y' en minúscula salvo al inicio).
    """
    if raw_nombre is None:
        return ""
    s = str(raw_nombre)
    if not s.strip() or s.strip().startswith("#"):
        return ""

    # Remover saltos de línea / tabs y puntuación basura
    s = s.replace("\r", " ").replace("\n", " ").replace("\t", " ")
    # Si alguien pegó un RUT dentro del nombre, removerlo antes de limpiar puntuación
    s = _EMBEDDED_RUT_RE.sub(" ", s)
    s = _PUNCT_TO_SPACE_RE.sub(" ", s)
    # Quitar puntos sueltos o guiones sueltos al borde de palabras
    s = re.sub(r"[.\-]+", " ", s)
    # Quitar dígitos residuales aislados o pegados al final
    s = re.sub(r"\d+", " ", s)
    s = _MULTI_SPACE_RE.sub(" ", s).strip()
    if not s:
        return ""

    palabras = s.lower().split(" ")
    resultado = []
    for idx, palabra in enumerate(palabras):
        if idx > 0 and palabra in LOWERCASE_CONNECTORS:
            resultado.append(palabra)
        else:
            # Capitalizar primera letra preservando tildes/ñ
            resultado.append(palabra[0].upper() + palabra[1:] if len(palabra) > 1 else palabra.upper())

    return " ".join(resultado)


def normalizar_clave_homonimo(nombre: str) -> str:
    """Normaliza acentos y mayúsculas para detectar homónimos (ej. Carlos Diaz / Carlos Díaz)."""
    nfkd = unicodedata.normalize("NFKD", nombre)
    sin_tildes = "".join(c for c in nfkd if not unicodedata.combining(c))
    return _MULTI_SPACE_RE.sub(" ", sin_tildes).strip().lower()


def parsear_edad_valida(raw_edad: Any) -> int | None:
    """Retorna entero entre 10 y 110 si es válido; de lo contrario None."""
    if raw_edad is None or isinstance(raw_edad, bool):
        return None
    val: int | None = None
    if isinstance(raw_edad, int):
        val = raw_edad
    elif isinstance(raw_edad, float):
        if raw_edad == raw_edad and raw_edad.is_integer():
            val = int(raw_edad)
    else:
        s = str(raw_edad).strip()
        if s.isdigit():
            val = int(s)
    if val is not None and MIN_EDAD <= val <= MAX_EDAD:
        return val
    return None


def parsear_fecha_orden(raw_fecha: Any, raw_fecha_orig: Any) -> str:
    """Genera una clave ISO ordenable cronológicamente para elegir la edad más reciente."""
    for candidate in (raw_fecha, raw_fecha_orig):
        if isinstance(candidate, dt.datetime):
            return candidate.strftime("%Y-%m-%d %H:%M:%S")
        if isinstance(candidate, dt.date):
            return candidate.strftime("%Y-%m-%d 00:00:00")
        if isinstance(candidate, str) and candidate.strip():
            txt = candidate.strip()
            for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
                try:
                    return dt.datetime.strptime(txt[:10], fmt).strftime("%Y-%m-%d 00:00:00")
                except ValueError:
                    continue
    return "0000-00-00 00:00:00"


def sql_quote(value: str) -> str:
    """Escapa comillas simples para literales SQLite."""
    return "'" + value.replace("'", "''") + "'"


def main() -> None:
    if not EXCEL_PATH.exists():
        raise FileNotFoundError(f"No existe el archivo Excel: {EXCEL_PATH}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    wb = openpyxl.load_workbook(EXCEL_PATH, read_only=True, data_only=True)
    if SHEET_NAME not in wb.sheetnames:
        raise ValueError(f"La hoja '{SHEET_NAME}' no existe en {EXCEL_PATH}. Hojas: {wb.sheetnames}")

    ws = wb[SHEET_NAME]
    rows_iter = ws.iter_rows(values_only=True)
    headers = next(rows_iter)
    col_idx = {str(h).strip(): idx for idx, h in enumerate(headers) if h is not None}

    idx_id = col_idx["id"]
    idx_fecha = col_idx["Fecha"]
    idx_nombre = col_idx["Nombre"]
    idx_rut = col_idx["Rut"]
    idx_edad = col_idx["Edad"]
    idx_fecha_orig = col_idx.get("Fecha original")
    idx_archivo = col_idx.get("Archivo")
    idx_hoja = col_idx.get("Hoja")
    idx_fila_origen = col_idx.get("Fila origen")

    total_filas = 0
    filas_rut_valido = 0
    filas_rut_invalido = 0

    motivos_canonicos = Counter()
    motivos_detalle = Counter()
    ruts_invalidos_rows: list[list[Any]] = []

    # Estructuras de agregación estrictamente por RUT normalizado
    nombres_por_rut: dict[str, Counter[str]] = defaultdict(Counter)
    edades_por_rut: dict[str, list[tuple[str, int, int]]] = defaultdict(list)
    filas_por_rut: Counter[str] = Counter()

    for excel_row_num, row in enumerate(rows_iter, start=2):
        total_filas += 1
        raw_id = row[idx_id] if idx_id < len(row) else None
        raw_fecha = row[idx_fecha] if idx_fecha < len(row) else None
        raw_nombre = row[idx_nombre] if idx_nombre < len(row) else None
        raw_rut = row[idx_rut] if idx_rut < len(row) else None
        raw_edad = row[idx_edad] if idx_edad < len(row) else None
        raw_fecha_orig = row[idx_fecha_orig] if idx_fecha_orig is not None and idx_fecha_orig < len(row) else None
        raw_archivo = row[idx_archivo] if idx_archivo is not None and idx_archivo < len(row) else None
        raw_hoja = row[idx_hoja] if idx_hoja is not None and idx_hoja < len(row) else None
        raw_fila_orig = row[idx_fila_origen] if idx_fila_origen is not None and idx_fila_origen < len(row) else None

        valido, rut_norm, motivo, detalle = normalizar_y_validar_rut(raw_rut)

        if not valido or rut_norm is None:
            filas_rut_invalido += 1
            assert motivo is not None
            motivos_canonicos[motivo] += 1
            # Agrupar detalle sin exponer valores individuales de DV para poder rankear causas
            if motivo == "dv_invalido":
                motivos_detalle["dv_invalido"] += 1
            elif motivo == "rut_vacio":
                motivos_detalle["rut_vacio"] += 1
            else:
                motivos_detalle[f"{motivo}:{detalle.split(':')[0]}"] += 1

            fecha_str = (
                raw_fecha.strftime("%Y-%m-%d")
                if isinstance(raw_fecha, (dt.datetime, dt.date))
                else (str(raw_fecha) if raw_fecha is not None else "")
            )
            ruts_invalidos_rows.append(
                [
                    excel_row_num,
                    raw_id if raw_id is not None else "",
                    fecha_str,
                    str(raw_nombre).strip() if raw_nombre is not None else "",
                    str(raw_rut).strip() if raw_rut is not None else "",
                    str(raw_edad).strip() if raw_edad is not None else "",
                    motivo,
                    detalle,
                    raw_archivo or "",
                    raw_hoja or "",
                    raw_fila_orig if raw_fila_orig is not None else "",
                ]
            )
            continue

        filas_rut_valido += 1
        filas_por_rut[rut_norm] += 1

        nombre_limpio = limpiar_nombre(raw_nombre)
        if nombre_limpio:
            nombres_por_rut[rut_norm][nombre_limpio] += 1

        edad_valida = parsear_edad_valida(raw_edad)
        if edad_valida is not None:
            fecha_key = parsear_fecha_orden(raw_fecha, raw_fecha_orig)
            edades_por_rut[rut_norm].append((fecha_key, excel_row_num, edad_valida))

    wb.close()

    # Construir alumnos deduplicados por RUT
    alumnos_limpios: list[dict[str, Any]] = []
    sin_edad_valida_count = 0
    edad_menor_16_count = 0

    for rut_norm in sorted(filas_por_rut.keys()):
        counter_nombres = nombres_por_rut.get(rut_norm)
        if counter_nombres:
            # Más frecuente; en empate, más largo/completo; luego orden lexicográfico estable
            nombre_canonico = max(
                counter_nombres.items(),
                key=lambda item: (item[1], len(item[0]), item[0]),
            )[0]
        else:
            nombre_canonico = "Sin Nombre"

        edades_list = edades_por_rut.get(rut_norm)
        if edades_list:
            # Más reciente cronológicamente (y última fila en empate de fecha)
            edad_final = max(edades_list, key=lambda x: (x[0], x[1]))[2]
        else:
            edad_final = DEFAULT_EDAD
            sin_edad_valida_count += 1

        if edad_final <= 15:
            edad_menor_16_count += 1

        alumnos_limpios.append(
            {
                "rut": rut_norm,
                "nombre": nombre_canonico,
                "edad": edad_final,
                "estado": "activo",
                "registros_origen": filas_por_rut[rut_norm],
            }
        )

    # Detectar homónimos (mismo nombre normalizado, distinto RUT)
    grupos_por_nombre: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for alumno in alumnos_limpios:
        clave_nom = normalizar_clave_homonimo(alumno["nombre"])
        grupos_por_nombre[clave_nom].append(alumno)

    grupos_homonimos = {
        k: v for k, v in grupos_por_nombre.items() if len(v) > 1
    }

    ejemplos_homonimos: list[dict[str, Any]] = []
    # Priorizar Carlos Diaz / Carlos Díaz si existe en los homónimos
    carlos_keys = [k for k in grupos_homonimos if "carlos" in k and "diaz" in k]
    otros_keys = sorted(
        (k for k in grupos_homonimos if k not in carlos_keys),
        key=lambda k: (-len(grupos_homonimos[k]), k),
    )
    for k in carlos_keys + otros_keys[:10]:
        personas = grupos_homonimos[k]
        ejemplos_homonimos.append(
            {
                "nombre_normalizado": personas[0]["nombre"],
                "cantidad_ruts_distintos": len(personas),
                "personas": [
                    {"rut": p["rut"], "nombre": p["nombre"], "edad": p["edad"]}
                    for p in personas[:10]
                ],
            }
        )
        if len(ejemplos_homonimos) >= 10:
            break

    # 1. Escribir alumnos_limpios.csv
    alumnos_csv_path = OUTPUT_DIR / "alumnos_limpios.csv"
    with alumnos_csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["rut", "nombre", "edad", "estado", "registros_origen"])
        for a in alumnos_limpios:
            writer.writerow([a["rut"], a["nombre"], a["edad"], a["estado"], a["registros_origen"]])

    # 2. Escribir ruts_invalidos.csv
    invalidos_csv_path = OUTPUT_DIR / "ruts_invalidos.csv"
    with invalidos_csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "fila_excel",
                "id_origen",
                "fecha",
                "nombre_original",
                "rut_original",
                "edad_original",
                "motivo",
                "detalle",
                "archivo",
                "hoja",
                "fila_origen",
            ]
        )
        writer.writerows(ruts_invalidos_rows)

    # 3. Escribir seed_alumnos_2026.sql en bloques de 50 filas
    sql_path = OUTPUT_DIR / "seed_alumnos_2026.sql"
    with sql_path.open("w", encoding="utf-8") as f:
        f.write("-- Seed idempotente de alumnos 2026 generado desde Consolidado_2026.xlsx (hoja Datos)\n")
        f.write(f"-- Total personas únicas por RUT: {len(alumnos_limpios)}\n")
        f.write(f"-- Generado: {dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}\n\n")

        for start in range(0, len(alumnos_limpios), BATCH_SIZE):
            batch = alumnos_limpios[start : start + BATCH_SIZE]
            values_sql = ",\n  ".join(
                f"({sql_quote(a['rut'])}, {sql_quote(a['nombre'])}, {a['edad']}, {sql_quote(a['estado'])})"
                for a in batch
            )
            f.write(
                "INSERT INTO alumnos (rut, nombre, edad, estado) VALUES\n  "
                + values_sql
                + "\nON CONFLICT(rut) DO NOTHING;\n\n"
            )

    # 4. Escribir resumen_limpieza.json
    top_5_motivos_descarte = [
        {
            "motivo": motivo,
            "cantidad": count,
            "porcentaje_sobre_invalidos": round((count / filas_rut_invalido) * 100, 2) if filas_rut_invalido else 0.0,
        }
        for motivo, count in motivos_detalle.most_common(5)
    ]

    resumen = {
        "archivo_fuente": str(EXCEL_PATH),
        "hoja_fuente": SHEET_NAME,
        "total_filas_leidas": total_filas,
        "filas_rut_valido": filas_rut_valido,
        "filas_rut_invalido": filas_rut_invalido,
        "personas_unicas_rut": len(alumnos_limpios),
        "personas_sin_edad_valida_fallback_18": sin_edad_valida_count,
        "personas_edad_10_a_15": edad_menor_16_count,
        "nombres_homonimos_count": len(grupos_homonimos),
        "personas_con_nombre_homonimo_count": sum(len(v) for v in grupos_homonimos.values()),
        "ejemplos_homonimos": ejemplos_homonimos,
        "motivos_descarte_canonicos": dict(motivos_canonicos.most_common()),
        "top_5_motivos_descarte": top_5_motivos_descarte,
        "archivos_generados": {
            "alumnos_limpios_csv": str(alumnos_csv_path),
            "ruts_invalidos_csv": str(invalidos_csv_path),
            "seed_alumnos_2026_sql": str(sql_path),
        },
    }

    resumen_path = OUTPUT_DIR / "resumen_limpieza.json"
    with resumen_path.open("w", encoding="utf-8") as f:
        json.dump(resumen, f, ensure_ascii=False, indent=2)

    print(json.dumps(resumen, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
