'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { DocumentAudienceStats } from '../actions/document-admin-actions';

interface PublishConfirmBoxProps {
  audience: DocumentAudienceStats | null;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function PublishConfirmBox({
  audience,
  busy,
  onConfirm,
  onCancel,
}: PublishConfirmBoxProps) {
  return (
    <div className="p-4 rounded-xl border-2 border-primary bg-primary/10 space-y-3">
      <p className="text-xs text-slate-800">
        Cette action va publier la version officielle et envoyer un email en CCI à{' '}
        <strong>{audience?.count ?? 0}</strong> destinataire(s) (exclus :{' '}
        {audience?.excludedOneDay ?? 0} one-day, {audience?.excludedBlacklist ?? 0} blacklist).
        Les comptes visitor sont inclus.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Confirmer la publication</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          Annuler
        </button>
      </div>
    </div>
  );
}
