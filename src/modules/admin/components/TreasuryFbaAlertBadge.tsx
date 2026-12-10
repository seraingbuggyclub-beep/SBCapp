'use client';

import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import { FbaVerificationStatus } from '@/types/models';

export function TreasuryFbaPendingBanner({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <div className="p-3.5 rounded-xl bg-yellow-500/15 border border-yellow-500/40 text-yellow-300 font-mono text-xs flex items-center gap-3">
      <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0" />
      <div>
        <strong className="uppercase text-yellow-400">
          Contrôle FBA requis ({count} dossier{count > 1 ? 's' : ''})
        </strong>
        <span className="block text-[11px] text-foreground/80">
          {count} pilote{count > 1 ? 's ont' : ' a'} choisi la cotisation sans FBA avec une licence non trouvée automatiquement. Vérifiez leur affiliation sur fba-rc.be ou réclamez le complément d&apos;assurance.
        </span>
      </div>
    </div>
  );
}

export function TreasuryFbaStatusBadge({
  status,
  supplementAmount,
}: {
  status?: FbaVerificationStatus;
  supplementAmount?: number;
}) {
  if (!status || status === 'not_applicable') return null;

  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-green-500/15 text-green-400 border border-green-500/30">
        <ShieldCheck className="w-2.5 h-2.5" />
        FBA Vérifiée
      </span>
    );
  }

  if (status === 'unverified_pending_review') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 animate-pulse">
        <AlertTriangle className="w-2.5 h-2.5" />
        FBA à vérifier
      </span>
    );
  }

  if (status === 'rejected_supplement_due') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-secondary/20 text-secondary border border-secondary/40">
        <ShieldAlert className="w-2.5 h-2.5" />
        Complément FBA dû (+{Number(supplementAmount || 10).toFixed(0)}€)
      </span>
    );
  }

  return null;
}
