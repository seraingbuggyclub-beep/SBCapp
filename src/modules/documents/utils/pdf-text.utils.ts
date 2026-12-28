import { PDFFont } from 'pdf-lib';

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

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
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

export function isTableSeparator(line: string): boolean {
  const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function parseTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => normalizeWinAnsi(c.trim()));
}
