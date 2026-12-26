export type DocFontFamily = 'sans' | 'serif' | 'mono';
export type DocFontSize = 'sm' | 'md' | 'lg';

export interface ParsedDocumentDirectives {
  font: DocFontFamily;
  size: DocFontSize;
  body: string;
}

const FONT_RE = /^@font:(sans|serif|mono)\s*$/i;
const SIZE_RE = /^@size:(sm|md|lg)\s*$/i;

export function parseDocumentDirectives(content: string): ParsedDocumentDirectives {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let font: DocFontFamily = 'sans';
  let size: DocFontSize = 'md';
  let idx = 0;

  while (idx < lines.length) {
    const trimmed = lines[idx].trim();
    const fontMatch = FONT_RE.exec(trimmed);
    if (fontMatch) {
      font = fontMatch[1].toLowerCase() as DocFontFamily;
      idx++;
      continue;
    }
    const sizeMatch = SIZE_RE.exec(trimmed);
    if (sizeMatch) {
      size = sizeMatch[1].toLowerCase() as DocFontSize;
      idx++;
      continue;
    }
    if (trimmed === '' && idx > 0) {
      idx++;
      continue;
    }
    break;
  }

  return {
    font,
    size,
    body: lines.slice(idx).join('\n'),
  };
}

export function setDocumentDirectives(
  content: string,
  nextFont: DocFontFamily,
  nextSize: DocFontSize
): string {
  const { body } = parseDocumentDirectives(content);
  const headers: string[] = [];
  if (nextFont !== 'sans') headers.push(`@font:${nextFont}`);
  if (nextSize !== 'md') headers.push(`@size:${nextSize}`);
  if (headers.length === 0) return body;
  return `${headers.join('\n')}\n\n${body}`;
}
