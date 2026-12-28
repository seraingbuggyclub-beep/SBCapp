import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { CLUB_CONFIG } from '@/config/club';
import { DocumentSlug, PaperFormat, PaperOrientation } from '../schemas/document.schema';
import { parseDocumentDirectives } from './document-directives';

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

/** Normalise les caractères hors WinAnsi (Windows-1252) pour éviter toute erreur pdf-lib. */
export function normalizeWinAnsi(input: string): string {
  return input
    .replace(/\u2019|\u2018/g, "'")
    .replace(/\u201C|\u201D|\u00AB|\u00BB/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0|\u202F/g, ' ')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u0153/g, 'oe')
    .replace(/\u0152/g, 'OE')
    .replace(/\u20AC/g, 'EUR')
    .replace(/\*\*|__/g, '')
    .replace(/^\[(left|center|right)\]|\[\/(left|center|right)\]$/gi, '')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function isTableSeparator(line: string): boolean {
  const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => normalizeWinAnsi(c.trim()));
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
  const baseFontSize = docSize === 'sm' ? 9 : docSize === 'lg' ? 11.5 : 10;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 16) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawLines = (text: string, font: PDFFont, size: number, indent = 0, color = BLACK, gap = 3.5) => {
    const clean = normalizeWinAnsi(text);
    const wrapped = wrapText(clean, font, size, contentWidth - indent);
    const lineHeight = size + gap;
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: margin + indent, y: y - size, size, font, color });
      y -= lineHeight;
    }
  };

  // En-tête officiel N&B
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
  drawLines(titleClean, boldFont, 15, 0, BLACK, 4);

  if (printedDate) {
    const impText = normalizeWinAnsi(`Imprimé le ${printedDate}`);
    page.drawText(impText, { x: pageWidth - margin - regularFont.widthOfTextAtSize(impText, 8), y: y + 4, size: 8, font: regularFont, color: MUTED });
  }

  y -= 6;
  page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 1.5, color: BLACK });
  y -= 14;

  // Rendu du corps Markdown
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  let tableRows: string[][] | null = null;

  const flushTable = () => {
    if (!tableRows || tableRows.length === 0) return;
    const cols = Math.max(...tableRows.map((r) => r.length));
    const colWidth = contentWidth / Math.max(cols, 1);
    const cellSize = Math.max(baseFontSize - 1, 8);
    const padX = 5;
    const padY = 4;

    tableRows.forEach((row, rIdx) => {
      const isHeader = rIdx === 0;
      const cellFont = isHeader ? boldFont : regularFont;
      const wrappedCells = Array.from({ length: cols }, (_, cIdx) =>
        wrapText(row[cIdx] || '', cellFont, cellSize, colWidth - padX * 2)
      );
      const maxLines = Math.max(...wrappedCells.map((wc) => wc.length), 1);
      const rowHeight = maxLines * (cellSize + 2.5) + padY * 2;
      ensureSpace(rowHeight);

      page.drawRectangle({
        x: margin,
        y: y - rowHeight,
        width: contentWidth,
        height: rowHeight,
        color: isHeader ? HEADER_BG : rIdx % 2 === 0 ? ZEBRA_BG : rgb(1, 1, 1),
        borderColor: BORDER,
        borderWidth: 0.6,
      });

      wrappedCells.forEach((wc, cIdx) => {
        const cellX = margin + cIdx * colWidth;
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
      y -= 6;
      drawLines(trimmed.replace(/^#{1}\s+/, ''), boldFont, baseFontSize + 4, 0, BLACK, 4);
      y -= 2;
    } else if (/^#{2}\s+/.test(trimmed)) {
      y -= 5;
      drawLines(trimmed.replace(/^#{2}\s+/, ''), boldFont, baseFontSize + 2.5, 0, BLACK, 3.5);
      y -= 1;
    } else if (/^#{3,4}\s+/.test(trimmed)) {
      y -= 3;
      drawLines(trimmed.replace(/^#{3,4}\s+/, ''), boldFont, baseFontSize + 1, 0, BLACK, 3);
    } else if (/^[-*]\s+/.test(trimmed)) {
      drawLines(`- ${trimmed.replace(/^[-*]\s+/, '')}`, regularFont, baseFontSize, 10, BLACK, 3);
    } else {
      drawLines(trimmed, regularFont, baseFontSize, 0, BLACK, 3);
    }
  }
  flushTable();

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
