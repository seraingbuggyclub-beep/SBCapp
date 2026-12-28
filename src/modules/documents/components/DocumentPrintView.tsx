'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { CLUB_CONFIG } from '@/config/club';
import { PaperFormat, PaperOrientation } from '../schemas/document.schema';
import DocumentContentRenderer from '../utils/render-content';

interface DocumentPrintViewProps {
  slug: string;
  title: string;
  content: string;
  version: number;
  paperFormat: PaperFormat;
  orientation: PaperOrientation;
  publishedAt: string | null;
  fromAdmin?: boolean;
}

export default function DocumentPrintView({
  slug,
  title,
  content,
  version,
  paperFormat,
  orientation,
  publishedAt,
  fromAdmin = false,
}: DocumentPrintViewProps) {
  const formattedDate = publishedAt
    ? new Date(publishedAt).toLocaleDateString('fr-BE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Brouillon';

  const printedDate =
    slug === 'roi'
      ? new Date().toLocaleDateString('fr-BE', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      : null;

  const backHref = fromAdmin ? '/admin?tab=documents' : `/documents/${slug}`;
  const backLabel = fromAdmin ? "Retour à l'administration" : 'Retour au document';

  const printCss = `
    @page { size: ${paperFormat} ${orientation}; margin: 12mm; }
    .sbc-print-root table {
      border-collapse: collapse !important;
      width: 100% !important;
    }
    .sbc-print-root thead tr {
      background: #e5e5e5 !important;
    }
    .sbc-print-root tbody tr:nth-child(odd) {
      background: #ffffff !important;
    }
    .sbc-print-root tbody tr:nth-child(even) {
      background: #f5f5f5 !important;
    }
    .sbc-print-root th {
      border: 1px solid #999999 !important;
      color: #000000 !important;
    }
    .sbc-print-root td {
      border: 1px solid #cccccc !important;
      color: #000000 !important;
    }
    .sbc-charte-2col {
      column-count: 2;
      column-gap: 28pt;
      column-rule: 1px solid #d4d4d4;
    }
    .sbc-charte-2col h1,
    .sbc-charte-2col h2,
    .sbc-charte-2col h3,
    .sbc-charte-2col h4 {
      break-after: avoid;
      page-break-after: avoid;
    }
    .sbc-charte-2col li,
    .sbc-charte-2col tr,
    .sbc-charte-2col table {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    @media print {
      .sbc-print-root {
        filter: grayscale(100%);
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        background: #ffffff !important;
        color: #000000 !important;
      }
      .sbc-print-root * {
        color: #000000 !important;
        border-color: #999999 !important;
        box-shadow: none !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .sbc-print-root thead tr {
        background: #e5e5e5 !important;
      }
      .sbc-print-root tbody tr:nth-child(even) {
        background: #f5f5f5 !important;
      }
      .sbc-print-root th,
      .sbc-print-root td {
        border: 1px solid #999999 !important;
      }
    }
  `;

  return (
    <div className="sbc-print-root min-h-screen bg-[#f5f5f5] text-black py-6 px-3 sm:px-6 print:bg-white print:p-0">
      <style>{printCss}</style>

      <div className="max-w-5xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={backHref}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#cccccc] bg-white text-black hover:bg-[#f5f5f5] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#555555] font-medium">
            Format configuré : {paperFormat} {orientation === 'portrait' ? 'portrait' : 'paysage'} (impression N&amp;B)
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-black text-white hover:bg-[#222222] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimer / Exporter PDF</span>
          </button>
        </div>
      </div>

      <article className="max-w-5xl mx-auto bg-white border border-[#cccccc] rounded-xl p-6 sm:p-10 shadow-sm print:border-0 print:rounded-none print:shadow-none print:max-w-none print:p-0">
        <header className="border-b-2 border-black pb-4 mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#333333]">
              {CLUB_CONFIG.name}
            </p>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-black mt-0.5">
              {title}
            </h1>
          </div>
          <div className="text-xs text-[#444444] sm:text-right">
            <p className="font-bold text-black">Version {version}</p>
            <p>Publié le {formattedDate}</p>
            {printedDate && (
              <p className="text-[10px] text-[#666666]">Imprimé le {printedDate}</p>
            )}
          </div>
        </header>

        <div className={slug === 'charte_bienveillance' ? 'sbc-charte-2col' : undefined}>
          <DocumentContentRenderer content={content} className="text-black" />
        </div>
      </article>
    </div>
  );
}
