'use client';

import React, { useState } from 'react';
import { ShieldAlert, CheckCircle2, XCircle, Users, User } from 'lucide-react';
import type { BarRegisterCashMovementItem } from '@/modules/buvette/schemas/register.schema';
import type { PendingZClosureItem } from '@/modules/buvette/actions/register-validation-actions';

interface RegisterValidationQueueProps {
  pendingMovements: BarRegisterCashMovementItem[];
  pendingSessions: PendingZClosureItem[];
  onValidateMovement: (id: string, action: 'APPROVE' | 'REJECT') => Promise<void>;
  onValidateSession: (id: string, action: 'APPROVE' | 'REJECT') => Promise<void>;
}

export default function RegisterValidationQueue({
  pendingMovements,
  pendingSessions,
  onValidateMovement,
  onValidateSession,
}: RegisterValidationQueueProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (pendingMovements.length === 0 && pendingSessions.length === 0) {
    return null;
  }

  const runMovement = async (id: string, action: 'APPROVE' | 'REJECT') => {
    setBusyId(id);
    await onValidateMovement(id, action);
    setBusyId(null);
  };

  const runSession = async (id: string, action: 'APPROVE' | 'REJECT') => {
    setBusyId(id);
    await onValidateSession(id, action);
    setBusyId(null);
  };

  return (
    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-3">
      <div className="flex items-center gap-2 text-amber-300 font-anybody font-bold text-sm uppercase">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <span>
          À valider par un administrateur ({pendingMovements.length + pendingSessions.length})
        </span>
      </div>
      <p className="text-[11px] text-amber-200/80">
        Tant qu&apos;un élément est en attente ou refusé, aucune écriture n&apos;est injectée dans le Grand Livre ni le Livre de caisse.
      </p>

      <div className="space-y-2">
        {pendingMovements.map((m) => (
          <div
            key={m.id}
            className="p-3 rounded-lg bg-[#111] border border-[#353535] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="text-white font-bold">
                {m.type === 'SKIM_OUT' ? 'Ponction banque' : m.type === 'FLOAT_IN' ? 'Fond de caisse' : 'Ajustement'}
                {' '}— {m.register_name} ({m.amount.toFixed(2)} €)
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-foreground/60">
                <span>{new Date(m.created_at).toLocaleString('fr-BE')}</span>
                {m.counted_with_referent ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <Users className="w-3 h-3" /> Compté à 2 avec {m.witness_name || 'Référent'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <User className="w-3 h-3" /> Compté par admin seul
                  </span>
                )}
                {m.note && <span>| {m.note}</span>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyId === m.id}
                onClick={() => runMovement(m.id, 'APPROVE')}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Valider
              </button>
              <button
                type="button"
                disabled={busyId === m.id}
                onClick={() => runMovement(m.id, 'REJECT')}
                className="px-3 py-1.5 rounded-lg bg-secondary/20 hover:bg-secondary/30 border border-secondary/40 text-secondary font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" /> Refuser
              </button>
            </div>
          </div>
        ))}

        {pendingSessions.map((s) => (
          <div
            key={s.id}
            className="p-3 rounded-lg bg-[#111] border border-[#353535] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="text-white font-bold">
                Clôture Z — {s.register_name} (Compté : {s.closing_cash_counted.toFixed(2)} €)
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
