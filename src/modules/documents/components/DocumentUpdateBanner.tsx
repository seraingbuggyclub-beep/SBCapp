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
          ? 'border-secondary bg-secondary/15 text-white'
          : 'border-amber-400/50 bg-amber-500/10 text-amber-100'
      }`}
    >
      <div className="flex items-start gap-3">
        {requiresRevalidation ? (
          <AlertTriangle className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
        ) : (
          <FileText className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-bold text-sm uppercase tracking-wide text-white">
            {requiresRevalidation
              ? `Mise à jour obligatoire : ${title} (v${version})`
              : `Nouvelle version : ${title} (v${version})`}
          </div>
          {changeSummary && (
            <p className="text-xs leading-relaxed text-zinc-200 break-words">
              <strong className="text-white">Résumé des changements :</strong> {changeSummary}
            </p>
          )}
          {error && <p className="text-xs text-red-300 font-medium">{error}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={`/documents/${slug}`}
          className="min-h-[44px] px-4 py-2.5 rounded-lg bg-primary text-black hover:bg-primary/90 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors"
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>{requiresRevalidation ? 'Lire et revalider' : 'Consulter le document'}</span>
        </Link>

        {!requiresRevalidation && (
          <button
            type="button"
            onClick={handleAck}
            disabled={submitting}
            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#454545] bg-surface text-white hover:bg-surface-high text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>J&apos;ai pris connaissance</span>
          </button>
        )}
      </div>
    </div>
  );
}
