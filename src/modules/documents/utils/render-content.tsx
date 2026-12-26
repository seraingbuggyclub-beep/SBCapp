import React from 'react';
import { parseDocumentDirectives } from './document-directives';

interface DocumentContentRendererProps {
  content: string;
  className?: string;
}

const FONT_CLASS_MAP = {
  sans: 'font-sans',
  serif: 'font-serif',
  mono: 'font-mono',
} as const;

const BODY_SIZE_MAP = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
} as const;

const ALIGN_CLASS_MAP = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const;

function extractAlignment(line: string): { alignClass: string; text: string } {
  const match = /^\[(left|center|right)\]([\s\S]*)\[\/\1\]$/.exec(line.trim());
  if (!match) return { alignClass: '', text: line };
  const align = match[1] as 'left' | 'center' | 'right';
  return { alignClass: ALIGN_CLASS_MAP[align], text: match[2].trim() };
}

function parseTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function renderInlineFormatting(text: string, keyPrefix: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-i-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return <span key={key} className="underline">{part.slice(2, -2)}</span>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

/**
 * Rendu Markdown sobre en JSX pur (aucun dangerouslySetInnerHTML).
 * Supporte : directives @font/@size, alignements [left|center|right],
 * titres (#..####), gras (**), italique (*), souligné (__), listes et tableaux.
 */
export default function DocumentContentRenderer({ content, className = '' }: DocumentContentRendererProps) {
  const { font, size, body } = parseDocumentDirectives(content);
  const bodySize = BODY_SIZE_MAP[size];
  const lines = body.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;
  let tableRows: string[][] | null = null;
  let keyCounter = 0;

  const flushList = () => {
    if (!listItems || listItems.items.length === 0) return;
    const key = `list-${keyCounter++}`;
    const Tag = listItems.ordered ? 'ol' : 'ul';
    const listClass = listItems.ordered ? 'list-decimal' : 'list-disc';
    blocks.push(
      <Tag key={key} className={`${listClass} pl-5 space-y-1 ${bodySize} leading-relaxed`}>
        {listItems.items.map((item, idx) => (
          <li key={`${key}-${idx}`}>{renderInlineFormatting(item, `${key}-${idx}`)}</li>
        ))}
      </Tag>
    );
    listItems = null;
  };

  const flushTable = () => {
    if (!tableRows || tableRows.length === 0) return;
    const key = `table-${keyCounter++}`;
    const [header, ...rows] = tableRows;
    blocks.push(
      <div key={key} className="overflow-x-auto my-3">
        <table className={`w-full border-collapse border border-[#999999] ${bodySize} text-left`}>
          <thead>
            <tr className="bg-[#e5e5e5]">
              {header.map((cell, idx) => (
                <th key={`${key}-th-${idx}`} className="border border-[#999999] px-3 py-2 font-bold text-black">
                  {renderInlineFormatting(cell, `${key}-th-${idx}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={`${key}-tr-${rIdx}`} className="odd:bg-white even:bg-[#f5f5f5]">
                {row.map((cell, cIdx) => (
                  <td key={`${key}-td-${rIdx}-${cIdx}`} className="border border-[#cccccc] px-3 py-2 text-black">
                    {renderInlineFormatting(cell, `${key}-td-${rIdx}-${cIdx}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      flushTable();
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushList();
      if (isTableSeparator(trimmed)) continue;
      if (!tableRows) tableRows = [];
      tableRows.push(parseTableRow(trimmed));
      continue;
    }

    flushTable();

    const { alignClass, text } = extractAlignment(trimmed);
    const headings: Array<[string, string, 'h1' | 'h2' | 'h3' | 'h4']> = [
      ['#### ', `font-bold ${bodySize} mt-4 mb-1`, 'h4'],
      ['### ', 'font-bold text-base mt-4 mb-1.5', 'h3'],
      ['## ', 'font-bold text-lg uppercase tracking-wide mt-6 mb-2 pb-1 border-b border-current/15', 'h2'],
      ['# ', 'font-black text-2xl uppercase tracking-tight mb-3', 'h1'],
    ];

    const matchedHeading = headings.find(([prefix]) => text.startsWith(prefix));
    if (matchedHeading) {
      flushList();
      const [prefix, hClass, Tag] = matchedHeading;
      const key = `${Tag}-${keyCounter++}`;
      blocks.push(
        <Tag key={key} className={`${hClass} ${alignClass}`}>
          {renderInlineFormatting(text.slice(prefix.length), key)}
        </Tag>
      );
      continue;
    }

    const unorderedMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (unorderedMatch) {
      if (!listItems || listItems.ordered) {
        flushList();
        listItems = { ordered: false, items: [] };
      }
      listItems.items.push(unorderedMatch[1]);
      continue;
    }

    const orderedMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      if (!listItems || !listItems.ordered) {
        flushList();
        listItems = { ordered: true, items: [] };
      }
      listItems.items.push(orderedMatch[1]);
      continue;
    }

    flushList();
    const key = `p-${keyCounter++}`;
    blocks.push(
      <p key={key} className={`${bodySize} leading-relaxed ${alignClass}`}>
        {renderInlineFormatting(text, key)}
      </p>
    );
  }

  flushList();
  flushTable();

  return <div className={`space-y-2.5 break-words ${FONT_CLASS_MAP[font]} ${className}`}>{blocks}</div>;
}
