import type { Styles } from 'jspdf-autotable';

export type TipoMovimientoInventario =
  | 'ingreso_nuevo'
  | 'entrega_prestamo'
  | 'devolucion'
  | 'danado'
  | 'perdido'
  | 'baja';

export type EstadoPrestamoInventario = 'activo' | 'devuelto' | 'cerrado';

export interface ActaInventarioMovimiento {
  id: number;
  item_id?: number;
  item_nombre: string;
  item_codigo?: string;
  tipo: TipoMovimientoInventario | string;
  cantidad: number;
  espacio_destino: string;
  responsable_nombre: string;
  responsable_cargo?: string;
  responsable_rut?: string;
  autorizado_por: string;
  estado_prestamo?: EstadoPrestamoInventario | string;
  motivo?: string;
  fecha?: string | null;
  created_at?: string | null;
}

const TIPO_ACTA_META: Record<string, { actaTitulo: string; movimientoLabel: string }> = {
  entrega_prestamo: {
    actaTitulo: 'Entrega / Préstamo',
    movimientoLabel: 'Entrega / Préstamo',
  },
  devolucion: {
    actaTitulo: 'Devolución',
    movimientoLabel: 'Devolución de Insumo',
  },
  baja: {
    actaTitulo: 'Baja de Insumos',
    movimientoLabel: 'Baja de Insumos',
  },
  ingreso_nuevo: {
    actaTitulo: 'Ingreso de Material',
    movimientoLabel: 'Ingreso de Material',
  },
  danado: {
    actaTitulo: 'Registro de Daño / Merma',
    movimientoLabel: 'Dañado / Pinchado',
  },
  perdido: {
    actaTitulo: 'Reporte de Pérdida / Extravío',
    movimientoLabel: 'Perdido / Extraviado',
  },
};

const ESTADO_LABELS: Record<string, string> = {
  activo: 'En préstamo',
  devuelto: 'Devuelto',
  cerrado: 'Cerrado / Registrado',
};

export function formatFolioActa(id: number | string): string {
  const num = Number(id);
  const padded =
    Number.isFinite(num) && num > 0 ? String(Math.trunc(num)).padStart(4, '0') : '0000';
  return `ACTA-INV-${padded}`;
}

function formatSantiagoDateTime(raw?: string | null): { full: string; shortDate: string } {
  const parsed = raw ? new Date(raw) : new Date();
  const validDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

  try {
    const full = new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(validDate);

    const shortDate = new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(validDate);

    return { full, shortDate };
  } catch {
    const iso = validDate.toISOString();
    return {
      full: iso.replace('T', ' ').slice(0, 16),
      shortDate: iso.slice(0, 10),
    };
  }
}

export async function generarActaInventarioPDF(
  movimiento: ActaInventarioMovimiento
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const folio = formatFolioActa(movimiento.id);
  const tipoMeta = TIPO_ACTA_META[movimiento.tipo] ?? {
    actaTitulo: 'Control de Inventario',
    movimientoLabel: String(movimiento.tipo || 'Movimiento'),
  };

  const fechaSource = movimiento.fecha || movimiento.created_at;
  const { full: fechaMovimientoTexto, shortDate: fechaCorta } =
    formatSantiagoDateTime(fechaSource);
  const { full: generadoEn } = formatSantiagoDateTime(null);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2;

  // Institutional header bar
  doc.setFillColor(15, 23, 42); // Slate-900
  doc.rect(0, 0, pageWidth, 27, 'F');
  doc.setFillColor(16, 185, 129); // Emerald-500 accent
  doc.rect(0, 27, pageWidth, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('TONWA GYM — Acta de Control de Inventario', marginX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Tipo de Acta: ${tipoMeta.actaTitulo}`, marginX, 19);

  // Right-aligned Folio and Date
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(52, 211, 153); // Emerald-400
  doc.text(`Folio: ${folio}`, pageWidth - marginX, 11.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Fecha: ${fechaMovimientoTexto}`, pageWidth - marginX, 19, { align: 'right' });

  // Summary strip cards
  let cursorY = 35;
  const estadoTexto =
    ESTADO_LABELS[movimiento.estado_prestamo ?? 'cerrado'] ??
    (movimiento.estado_prestamo ? String(movimiento.estado_prestamo) : 'Registrado');

  const summaryItems = [
    { label: 'FOLIO OFICIAL', value: folio },
    { label: 'TIPO DE ACTA', value: tipoMeta.actaTitulo },
    { label: 'ESTADO', value: estadoTexto },
  ];
  const cardGap = 3.5;
  const cardWidth = (contentWidth - cardGap * (summaryItems.length - 1)) / summaryItems.length;
  const cardHeight = 14;

  summaryItems.forEach((item, idx) => {
    const x = marginX + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(item.label, x + 3.2, cursorY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(item.value, x + 3.2, cursorY + 11);
  });

  cursorY += cardHeight + 7;

  // Section heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Detalle del Movimiento de Insumos', marginX, cursorY);
  cursorY += 3.5;

  const insumoTexto = movimiento.item_codigo
    ? `[${movimiento.item_codigo}] ${movimiento.item_nombre}`
    : movimiento.item_nombre;

  const cantidadNum = Number(movimiento.cantidad ?? 0);
  const cantidadTexto = `${cantidadNum} ${cantidadNum === 1 ? 'unidad' : 'unidades'}`;

  const rows: Array<[string, string]> = [
    ['Insumo', insumoTexto || '—'],
    ['Tipo de Movimiento', tipoMeta.movimientoLabel],
    ['Cantidad', cantidadTexto],
    ['Espacio / Destino', movimiento.espacio_destino?.trim() || '—'],
    ['Responsable / Receptor', movimiento.responsable_nombre?.trim() || '—'],
    ['Cargo', movimiento.responsable_cargo?.trim() || '—'],
    ['Autorizado por', movimiento.autorizado_por?.trim() || '—'],
    ['Motivo / Observaciones', movimiento.motivo?.trim() || 'Sin observaciones registradas.'],
  ];

  const colStyles: Record<number, Partial<Styles>> = {
    0: {
      cellWidth: 54,
      fontStyle: 'bold',
      fillColor: [248, 250, 252],
      textColor: [51, 65, 85],
    },
    1: {
      textColor: [15, 23, 42],
    },
  };

  autoTable(doc, {
    startY: cursorY,
    head: [['Campo', 'Información Registrada']],
    body: rows,
    margin: { left: marginX, right: marginX, top: 18, bottom: 20 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.2,
      cellPadding: { top: 3.4, right: 3.8, bottom: 3.4, left: 3.8 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.8,
      halign: 'left',
      cellPadding: { top: 3.2, right: 3.8, bottom: 3.2, left: 3.8 },
    },
    columnStyles: colStyles,
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 75;

  // Institutional attestation clause
  let boxY = tableEndY + 8;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  const clauseText =
    'Mediante la presente acta se deja constancia formal del movimiento de inventario deportivo indicado en la tabla superior. Quienes suscriben validan la entrega, recepción, devolución o baja conforme a los procedimientos de control interno de TONWA GYM.';
  const wrappedClause = doc.splitTextToSize(clauseText, contentWidth - 8);
  const clauseHeight = wrappedClause.length * 4.2 + 6;

  if (boxY + clauseHeight + 66 > pageHeight - 16) {
    doc.addPage();
    boxY = 20;
  }

  doc.roundedRect(marginX, boxY, contentWidth, clauseHeight, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(wrappedClause, marginX + 4, boxY + 5);

  // Signature block at footer area
  const sigTopY = Math.max(boxY + clauseHeight + 12, pageHeight - 76);
  const sigGap = 10;
  const sigColW = (contentWidth - sigGap) / 2;
  const sigBoxH = 54;

  const drawSignatureBox = (
    x: number,
    titulo: string,
    nombre: string,
    cargo: string,
    rut: string
  ) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, sigTopY, sigColW, sigBoxH, 2, 2, 'FD');

    // Box header strip
    doc.setFillColor(241, 245, 249);
    doc.rect(x, sigTopY, sigColW, 7.5, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(x, sigTopY + 7.5, x + sigColW, sigTopY + 7.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(titulo, x + sigColW / 2, sigTopY + 5.1, { align: 'center' });

    // Signature line
    const lineY = sigTopY + 25;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(x + 8, lineY, x + sigColW - 8, lineY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Firma', x + sigColW / 2, lineY + 3.5, { align: 'center' });

    // Fields: Nombre, Cargo, RUT, Fecha
    const fieldX = x + 4.5;
    let fy = sigTopY + 33.5;
    const drawField = (label: string, val: string) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(`${label}:`, fieldX, fy);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const maxValWidth = sigColW - 20;
      const truncated = doc.splitTextToSize(val, maxValWidth)[0] ?? val;
      doc.text(truncated, fieldX + 13, fy);
      fy += 5;
    };

    drawField('Nombre', nombre);
    drawField('Cargo', cargo);
    drawField('RUT', rut);
    drawField('Fecha', fechaCorta || '____ / ____ / 20____');
  };

  drawSignatureBox(
    marginX,
    'AUTORIZA / ENTREGA',
    movimiento.autorizado_por?.trim() || '____________________________',
    'Administración / Encargado de Turno',
    '____________________________'
  );

  drawSignatureBox(
    marginX + sigColW + sigGap,
    'RECIBE / RESPONSABLE',
    movimiento.responsable_nombre?.trim() || '____________________________',
    movimiento.responsable_cargo?.trim() || 'Encargado / Responsable',
    movimiento.responsable_rut?.trim() || '____________________________'
  );

  // Page footer
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `TONWA GYM · Acta de Control de Inventario (${folio}) — Página ${page} de ${totalPages}`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Emitido: ${generadoEn}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  doc.save(`Acta_Inventario_${folio}.pdf`);
}
