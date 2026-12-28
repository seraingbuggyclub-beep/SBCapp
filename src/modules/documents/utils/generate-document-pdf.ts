import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { CLUB_CONFIG } from '@/config/club';
import { DocumentSlug, PaperFormat, PaperOrientation } from '../schemas/document.schema';
import { parseDocumentDirectives } from './document-directives';
import { isTableSeparator, normalizeWinAnsi, parseTableRow, wrapText } from './pdf-text.utils';

export { normalizeWinAnsi };

// Dimensions en points PDF (1 pt = 1/72 pouce)
const PAGE_SIZES: Record<PaperFormat, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
};

const BLACK = rgb(0, 0, 0);
const DARK = rgb(0.25, 0.25, 0.25);
const MUTED = rgb(0.42, 0.42, 0.42);
const BORDER = rgb(0.6, 0.6, 0.6);
const HEADER_BG = rgb(0.9, 0.9, 0.9);
const ZEBRA_BG = rgb(0.96, 0.96, 0.96);

export interface GenerateDocumentPdfInput {
  slug: DocumentSlug;
  title: string;
  content: string;
  version: number;
  paperFormat: PaperFormat;
  orientation: PaperOrientation;
  publishedAt: string | null;
}

export async function generateOfficialDocumentPdf(input: GenerateDocumentPdfInput): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const { font: docFont, size: docSize, body } = parseDocumentDirectives(input.content);

  const regularFont = await pdfDoc.embedFont(
    docFont === 'serif'
      ? StandardFonts.TimesRoman
      : docFont === 'mono'
        ? StandardFonts.Courier
        : StandardFonts.Helvetica
  );
  const boldFont = await pdfDoc.embedFont(
    docFont === 'serif'
      ? StandardFonts.TimesRomanBold
      : docFont === 'mono'
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold
  );

  const [baseW, baseH] = PAGE_SIZES[input.paperFormat];
  const pageWidth = input.orientation === 'landscape' ? baseH : baseW;
  const pageHeight = input.orientation === 'landscape' ? baseW : baseH;
  const margin = 38;
  const contentWidth = pageWidth - margin * 2;
  const isTwoCol = input.slug === 'charte_bienveillance';
  const colGap = 28;
  const colWidth = isTwoCol ? (contentWidth - colGap) / 2 : contentWidth;
  const baseFontSize = docSize === 'sm' ? 9 : docSize === 'lg' ? 11.5 : 10;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  let colIndex = 0;
  let bodyTopY = y;
  const dividerLines: Array<{ p: PDFPage; topY: number; bottomY: number }> = [];

  const getColX = () => margin + (isTwoCol && colIndex === 1 ? colWidth + colGap : 0);

  const advanceSlot = () => {
    if (isTwoCol && colIndex === 0) {
      colIndex = 1;
      y = bodyTopY;
      return;
    }
    if (isTwoCol) {
      dividerLines.push({ p: page, topY: bodyTopY, bottomY: margin + 20 });
    }
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    colIndex = 0;
    bodyTopY = pageHeight - margin;
    y = bodyTopY;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 16) {
      advanceSlot();
    }
  };

  const drawLines = (text: string, font: PDFFont, size: number, indent = 0, color = BLACK, gap = 3.5) => {
    const clean = normalizeWinAnsi(text);
    const wrapped = wrapText(clean, font, size, colWidth - indent);
    const lineHeight = size + gap;
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: getColX() + indent, y: y - size, size, font, color });
      y -= lineHeight;
    }
  };

  // En-tête officiel N&B (pleine largeur)
  const publishedDate = input.publishedAt
    ? new Date(input.publishedAt).toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'Non publié';
  const printedDate =
    input.slug === 'roi'
      ? new Date().toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric' })
      : null;

  page.drawText(normalizeWinAnsi(CLUB_CONFIG.name.toUpperCase()), { x: margin, y: y - 9, size: 9, font: boldFont, color: DARK });
  const versionText = `Version ${input.version}`;
  page.drawText(versionText, { x: pageWidth - margin - boldFont.widthOfTextAtSize(versionText, 10), y: y - 10, size: 10, font: boldFont, color: BLACK });
  y -= 15;

  const titleClean = normalizeWinAnsi(input.title.toUpperCase());
  const pubText = normalizeWinAnsi(`Publié le ${publishedDate}`);
  page.drawText(pubText, { x: pageWidth - margin - regularFont.widthOfTextAtSize(pubText, 8.5), y: y - 8, size: 8.5, font: regularFont, color: DARK });
  for (const tLine of wrapText(titleClean, boldFont, 15, contentWidth - 110)) {
    page.drawText(tLine, { x: margin, y: y - 15, size: 15, font: boldFont, color: BLACK });
    y -= 19;
  }

  if (printedDate) {
    const impText = normalizeWinAnsi(`Imprimé le ${printedDate}`);
    page.drawText(impText, { x: pageWidth - margin - regularFont.widthOfTextAtSize(impText, 8), y: y + 4, size: 8, font: regularFont, color: MUTED });
  }

  y -= 6;
  page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 1.5, color: BLACK });
  y -= 14;
  bodyTopY = y;

  // Rendu du corps Markdown
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  let tableRows: string[][] | null = null;

  const flushTable = () => {
    if (!tableRows || tableRows.length === 0) return;
    const cols = Math.max(...tableRows.map((r) => r.length));
    const cellWidth = colWidth / Math.max(cols, 1);
    const cellSize = Math.max(baseFontSize - 1, 8);
    const padX = 5;
    const padY = 4;

    tableRows.forEach((row, rIdx) => {
      const isHeader = rIdx === 0;
      const cellFont = isHeader ? boldFont : regularFont;
      const wrappedCells = Array.from({ length: cols }, (_, cIdx) =>
        wrapText(row[cIdx] || '', cellFont, cellSize, cellWidth - padX * 2)
      );
      const maxLines = Math.max(...wrappedCells.map((wc) => wc.length), 1);
      const rowHeight = maxLines * (cellSize + 2.5) + padY * 2;
      ensureSpace(rowHeight);
      const rx = getColX();

      page.drawRectangle({
        x: rx,
        y: y - rowHeight,
        width: colWidth,
        height: rowHeight,
        color: isHeader ? HEADER_BG : rIdx % 2 === 0 ? ZEBRA_BG : rgb(1, 1, 1),
        borderColor: BORDER,
        borderWidth: 0.6,
      });

      wrappedCells.forEach((wc, cIdx) => {
        const cellX = rx + cIdx * cellWidth;
        if (cIdx > 0) {
          page.drawLine({ start: { x: cellX, y }, end: { x: cellX, y: y - rowHeight }, thickness: 0.5, color: BORDER });
        }
        let cy = y - padY - cellSize;
        for (const textLine of wc) {
          page.drawText(textLine, { x: cellX + padX, y: cy, size: cellSize, font: cellFont, color: BLACK });
          cy -= cellSize + 2.5;
        }
      });

      y -= rowHeight;
    });
    y -= 8;
    tableRows = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      if (!isTableSeparator(trimmed)) {
        if (!tableRows) tableRows = [];
        tableRows.push(parseTableRow(trimmed));
      }
      continue;
    }
    flushTable();

    if (!trimmed) {
      y -= 5;
      continue;
    }
    if (/^#{1}\s+/.test(trimmed)) {
      ensureSpace(baseFontSize * 4.5 + 14);
      y -= 5;
      drawLines(trimmed.replace(/^#{1}\s+/, ''), boldFont, baseFontSize + 3.5, 0, BLACK, 3.5);
      y -= 2;
    } else if (/^#{2}\s+/.test(trimmed)) {
      ensureSpace(baseFontSize * 4 + 12);
      y -= 4;
      drawLines(trimmed.replace(/^#{2}\s+/, ''), boldFont, baseFontSize + 2, 0, BLACK, 3);
      y -= 1;
    } else if (/^#{3,4}\s+/.test(trimmed)) {
      ensureSpace(baseFontSize * 3.5 + 10);
      y -= 3;
      drawLines(trimmed.replace(/^#{3,4}\s+/, ''), boldFont, baseFontSize + 0.8, 0, BLACK, 2.5);
    } else if (/^[-*]\s+/.test(trimmed)) {
      drawLines(`- ${trimmed.replace(/^[-*]\s+/, '')}`, regularFont, baseFontSize, 9, BLACK, 2.8);
    } else {
      drawLines(trimmed, regularFont, baseFontSize, 0, BLACK, 2.8);
    }
  }
  flushTable();

  if (isTwoCol) {
    dividerLines.push({ p: page, topY: bodyTopY, bottomY: margin + 20 });
    const midX = margin + colWidth + colGap / 2;
    for (const d of dividerLines) {
      d.p.drawLine({
        start: { x: midX, y: d.topY },
        end: { x: midX, y: d.bottomY },
        thickness: 0.5,
        color: rgb(0.82, 0.82, 0.82),
      });
    }
  }

  // Pied de page numéroté (Page X / Y)
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    const footer = `${CLUB_CONFIG.shortName} - ${normalizeWinAnsi(input.title)} v${input.version} - Page ${idx + 1}/${pages.length}`;
    p.drawText(footer, {
      x: margin,
      y: 18,
      size: 7.5,
      font: regularFont,
      color: MUTED,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
