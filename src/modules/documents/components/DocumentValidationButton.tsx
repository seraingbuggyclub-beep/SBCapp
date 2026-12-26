'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { acceptOfficialDocument } from '../actions/document-accept-actions';
import { useAuth } from '@/hooks/useAuth';

interface DocumentValidationButtonProps {
  documentId: string;
  version: number;
  requiresRevalidation: boolean;
  alreadyAccepted: boolean;
}

export default function DocumentValidationButton({
  documentId,
  version,
  requiresRevalidation,
  alreadyAccepted,
}: DocumentValidationButtonProps) {
  const router = useRouter();
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(alreadyAccepted);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    return (
      <div className="min-h-[44px] px-4 py-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>
          {requiresRevalidation
            ? `Version v${version} validée`
            : `Prise de connaissance v${version} enregistrée`}
        </span>
      </div>
    );
  }

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    const res = await acceptOfficialDocument({ document_id: documentId, version });
    setBusy(false);
    if (!res.success) {
      setError(res.error || 'Erreur lors de la validation.');
      return;
    }
    setDone(true);
    await refresh();
    router.refresh();
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleConfirm}
        disabled={busy}
        className="min-h-[44px] px-5 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
        )}
        <span>
          {requiresRevalidation
            ? `Valider le ROI (version ${version})`
            : "J'ai pris connaissance"}
        </span>
      </button>
      {error && <p className="text-xs text-red-700 font-medium">{error}</p>}
    </div>
  );
}
