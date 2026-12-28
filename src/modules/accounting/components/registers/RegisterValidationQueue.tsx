'use client';

import React, { useState } from 'react';
import { ShieldAlert, CheckCircle2, XCircle } from 'lucide-react';
import type { PendingZClosureItem } from '@/modules/buvette/actions/register-validation-actions';

interface RegisterValidationQueueProps {
  pendingSessions: PendingZClosureItem[];
  onValidateSession: (id: string, action: 'APPROVE' | 'REJECT') => Promise<void>;
}

export default function RegisterValidationQueue({
  pendingSessions,
  onValidateSession,
}: RegisterValidationQueueProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (pendingSessions.length === 0) {
    return null;
  }

  const runSession = async (id: string, action: 'APPROVE' | 'REJECT') => {
    setBusyId(id);
    await onValidateSession(id, action);
    setBusyId(null);
  };

  return (
    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-3">
      <div className="flex items-center gap-2 text-amber-300 font-anybody font-bold text-sm uppercase">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <span>Clôtures fin de journée à valider ({pendingSessions.length})</span>
      </div>
      <p className="text-[11px] text-amber-200/80">
        Tant qu&apos;une clôture fin de journée est en attente ou refusée, aucune recette n&apos;est injectée dans le Grand Livre ni le Livre de caisse.
      </p>

      <div className="space-y-2">
        {pendingSessions.map((s) => (
          <div
            key={s.id}
            className="p-3 rounded-lg bg-[#111] border border-[#353535] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="text-white font-bold">
                Clôture fin de journée — {s.register_name} (Compté : {s.closing_cash_counted.toFixed(2)} €)
              </div>
              <div className="text-[10px] text-foreground/60">
                Attendu : {s.closing_cash_expected.toFixed(2)} € | Écart :{' '}
                <strong className={s.cash_difference < 0 ? 'text-secondary' : 'text-emerald-400'}>
                  {s.cash_difference >= 0 ? '+' : ''}{s.cash_difference.toFixed(2)} €
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyId === s.id}
                onClick={() => runSession(s.id, 'APPROVE')}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Valider
              </button>
              <button
                type="button"
                disabled={busyId === s.id}
                onClick={() => runSession(s.id, 'REJECT')}
                className="px-3 py-1.5 rounded-lg bg-secondary/20 hover:bg-secondary/30 border border-secondary/40 text-secondary font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" /> Refuser
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
