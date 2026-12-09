import type { Styles } from 'jspdf-autotable';

export interface PdfResumenItem {
  label: string;
  value: string | number;
}

export interface PdfColumna {
  header: string;
  align?: 'left' | 'center' | 'right';
  width?: number;
}

export interface GenerarPdfInstitucionalParams {
  titulo: string;
  subtitulo?: string;
  periodo?: string;
  filtros?: string;
  resumen?: PdfResumenItem[];
  columnas: Array<string | PdfColumna>;
  filas: Array<Array<string | number | null | undefined>>;
  nombreArchivo: string;
  responsable?: string;
}

function formatSantiagoDateTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().replace('T', ' ').slice(0, 19);
  }
}

export async function generarPdfInstitucional({
  titulo,
  subtitulo,
  periodo,
  filtros,
  resumen,
  columnas,
  filas,
  nombreArchivo,
  responsable = 'Administración TONWA',
}: GenerarPdfInstitucionalParams): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const orientation = columnas.length >= 6 ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const generatedAt = formatSantiagoDateTime(new Date());

  // Top institutional accent bar
  doc.setFillColor(15, 23, 42); // Slate-900 / dark navy
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setFillColor(16, 185, 129); // Emerald-500 accent line
  doc.rect(0, 24, pageWidth, 1.2, 'F');

  // Brand & metadata in header bar
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('TONWA — Gestión Deportiva', marginX, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225); // Slate-300
  doc.text('Informe Institucional Oficial', marginX, 17.5);

  // Right-aligned generation metadata in header bar
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emitido: ${generatedAt} (America/Santiago)`, pageWidth - marginX, 11, {
    align: 'right',
  });
  doc.text(`Responsable: ${responsable}`, pageWidth - marginX, 17.5, {
    align: 'right',
  });

  // Document title & subtitle
  let cursorY = 33;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(titulo, marginX, cursorY);
  cursorY += 5.5;

  if (subtitulo) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitulo, marginX, cursorY);
    cursorY += 5;
  }

  // Period & filters line
  const metaParts: string[] = [];
  if (periodo) metaParts.push(`Período: ${periodo}`);
  if (filtros) metaParts.push(`Filtros: ${filtros}`);
  if (metaParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const metaText = doc.splitTextToSize(metaParts.join('  ·  '), contentWidth);
    doc.text(metaText, marginX, cursorY);
    cursorY += metaText.length * 4 + 2;
  } else {
    cursorY += 2;
  }

  // Summary KPIs strip
  if (resumen && resumen.length > 0) {
    const gap = 3;
    const count = resumen.length;
    const cardWidth = (contentWidth - gap * (count - 1)) / count;
    const cardHeight = 14;

    resumen.forEach((item, idx) => {
      const x = marginX + idx * (cardWidth + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.8, 1.8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label.toUpperCase(), x + 3, cursorY + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(String(item.value), x + 3, cursorY + 11);
    });

    cursorY += cardHeight + 5;
  }

  // Normalize columns & column styles
  const normalizedCols: PdfColumna[] = columnas.map((c) =>
    typeof c === 'string' ? { header: c } : c
  );
  const head = [normalizedCols.map((c) => c.header)];
  const columnStyles: Record<number, Partial<Styles>> = {};
  normalizedCols.forEach((col, idx) => {
    const style: Partial<Styles> = {};
    if (col.align) style.halign = col.align;
    if (col.width) style.cellWidth = col.width;
    if (Object.keys(style).length > 0) {
      columnStyles[idx] = style;
    }
  });

  const body = filas.map((row) =>
    row.map((cell) => (cell === null || cell === undefined || cell === '' ? '—' : String(cell)))
  );

  autoTable(doc, {
    startY: cursorY,
    head,
    body:
      body.length > 0
        ? body
        : [
            [
              {
                content: 'No se encontraron registros para los criterios seleccionados.',
                colSpan: normalizedCols.length,
                styles: { halign: 'center', textColor: [100, 116, 139], fontStyle: 'italic' },
              },
            ],
          ],
    showHead: 'everyPage',
    margin: { left: marginX, right: marginX, top: 18, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: { top: 2.4, right: 2.8, bottom: 2.4, left: 2.8 },
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42], // Dark navy
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
      cellPadding: { top: 2.8, right: 2.8, bottom: 2.8, left: 2.8 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
  });

  // Add institutional footer with page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11.5, pageWidth - marginX, pageHeight - 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `TONWA · Informe Oficial — Página ${page} de ${totalPages}`,
      marginX,
      pageHeight - 7
    );
    doc.text(generatedAt, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const safeFilename = nombreArchivo.endsWith('.pdf') ? nombreArchivo : `${nombreArchivo}.pdf`;
  doc.save(safeFilename);
}
