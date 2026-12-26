'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, FileText, Loader2 } from 'lucide-react';
import { acceptOfficialDocument } from '../actions/document-accept-actions';

interface DocumentUpdateBannerProps {
  documentId: string;
  slug: 'roi' | 'charte_bienveillance';
  title: string;
  version: number;
  changeSummary: string | null;
  requiresRevalidation: boolean;
  onAccepted?: () => void;
}

export default function DocumentUpdateBanner({
  documentId,
  slug,
  title,
  version,
  changeSummary,
  requiresRevalidation,
  onAccepted,
}: DocumentUpdateBannerProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);

  if (acknowledged) return null;

  const handleAck = async () => {
    setSubmitting(true);
    setError(null);
    const res = await acceptOfficialDocument({ document_id: documentId, version });
    setSubmitting(false);
    if (!res.success) {
      setError(res.error || 'Erreur lors de la confirmation.');
      return;
    }
    setAcknowledged(true);
    onAccepted?.();
  };

  return (
    <div
      className={`p-4 sm:p-5 rounded-xl border-2 text-sm flex flex-col gap-3 ${
        requiresRevalidation
          ? 'border-secondary bg-secondary/10 text-slate-900'
          : 'border-primary/40 bg-primary/10 text-slate-900'
      }`}
    >
      <div className="flex items-start gap-3">
        {requiresRevalidation ? (
          <AlertTriangle className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
        ) : (
          <FileText className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-bold text-sm uppercase tracking-wide">
            {requiresRevalidation
              ? `Mise à jour obligatoire : ${title} (v${version})`
              : `Nouvelle version : ${title} (v${version})`}
          </div>
          {changeSummary && (
            <p className="text-xs leading-relaxed text-slate-700 break-words">
              <strong>Résumé des changements :</strong> {changeSummary}
            </p>
          )}
          {error && <p className="text-xs text-red-700 font-medium">{error}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={`/documents/${slug}`}
          className="min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors"
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>{requiresRevalidation ? 'Lire et revalider' : 'Consulter le document'}</span>
        </Link>

        {!requiresRevalidation && (
          <button
            type="button"
            onClick={handleAck}
            disabled={submitting}
            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>J&apos;ai pris connaissance</span>
          </button>
        )}
      </div>
    </div>
  );
}
