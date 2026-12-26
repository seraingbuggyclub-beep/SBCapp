'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, X } from 'lucide-react';
import { CLUB_CONFIG } from '@/config/club';
import ModalPortal from '@/components/ui/ModalPortal';
import { getPublishedDocumentBySlug } from '@/modules/documents/actions/document-read-actions';
import DocumentContentRenderer from '@/modules/documents/utils/render-content';

interface OfficialDocumentsModalProps {
  activeDoc: 'roi' | 'charte' | null;
  onClose: () => void;
}

export default function OfficialDocumentsModal({ activeDoc, onClose }: OfficialDocumentsModalProps) {
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState<string | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [content, setContent] = useState<string | null>(null);

  useEffect(() => {
    if (!activeDoc) return;
    let active = true;
    const slug = activeDoc === 'roi' ? 'roi' : 'charte_bienveillance';
    setLoading(true);
    setContent(null);
    setTitle(null);
    setVersion(null);

    getPublishedDocumentBySlug(slug)
      .then((res) => {
        if (!active) return;
        if (res.document) {
          setTitle(res.document.title);
          setVersion(res.document.current_version);
          setContent(res.resolvedContent);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeDoc]);

  if (!activeDoc) return null;

  const fallbackPdf =
    activeDoc === 'roi' ? '/reglement-ordre-interieur.pdf' : '/charte-bienveillance-comportement.pdf';
  const docSlug = activeDoc === 'roi' ? 'roi' : 'charte_bienveillance';

  return (
    <ModalPortal isOpen={Boolean(activeDoc)} onClose={onClose}>
      <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-white text-slate-900 p-5 sm:p-8 rounded-xl border border-slate-200 relative shadow-2xl space-y-5">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          title="Fermer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="border-b border-slate-200 pb-3 pr-12">
          <h3 className="font-bold text-lg sm:text-xl uppercase tracking-tight text-slate-900">
            {title ||
              (activeDoc === 'roi'
                ? "Règlement d'Ordre Intérieur (ROI)"
                : 'Charte de Bienveillance et de Comportement')}
          </h3>
          <p className="text-xs text-primary mt-0.5 font-medium">
            {CLUB_CONFIG.name}
            {version ? ` · Version ${version}` : ''}
          </p>
        </div>

        {loading ? (
          <p className="text-xs text-slate-600 py-4">Chargement du document...</p>
        ) : content ? (
          <DocumentContentRenderer content={content} className="text-slate-800" />
        ) : (
          <div className="space-y-3 text-sm text-slate-700">
            <p>
              La version éditable n&apos;est pas encore publiée. Vous pouvez consulter le document officiel actuel ci-dessous.
            </p>
            <a
              href={fallbackPdf}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 text-slate-900"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Ouvrir le PDF officiel</span>
            </a>
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          {content ? (
            <Link
              href={`/documents/${docSlug}`}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 text-slate-900"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Ouvrir la page complète</span>
            </Link>
          ) : (
            <span />
          )}
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
