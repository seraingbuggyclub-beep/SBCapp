'use client';

import React, { useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import { MembershipPaymentItem } from '@/types/models';
import { revertMembershipPayment } from '@/modules/payments/actions';
import { rejectFbaLicenseAndClaimSupplement } from '@/modules/payments/fba-supplement-actions';
import { TreasuryFbaStatusBadge } from './TreasuryFbaAlertBadge';

interface PilotTreasuryActionsProps {
  payment: MembershipPaymentItem | undefined;
  canEdit: boolean;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function PilotTreasuryActions({
  payment,
  canEdit,
  onSuccess,
  onError,
}: PilotTreasuryActionsProps) {
  const [loading, setLoading] = useState(false);

  if (!payment) return null;

  const handleRevert = async () => {
    setLoading(true);
    const res = await revertMembershipPayment(payment.id);
    setLoading(false);
    if (res.success) onSuccess('Paiement remis en attente.');
    else onError(res.error || 'Erreur remise en attente.');
  };

  const handleRejectFba = async () => {
    setLoading(true);
    const res = await rejectFbaLicenseAndClaimSupplement(payment.id);
    setLoading(false);
    if (res.success) {
      onSuccess(`Licence FBA invalidée. Complément de ${Number(res.supplementAmount || 10).toFixed(2)} € réclamé.`);
    } else {
      onError(res.error || 'Erreur rejet licence FBA.');
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <TreasuryFbaStatusBadge
        status={payment.fba_verification_status}
        supplementAmount={payment.supplement_amount}
      />

      {canEdit && (
        <div className="flex flex-wrap items-center gap-1">
          {payment.status === 'paid' && (
            <button
              type="button"
              disabled={loading}
              onClick={handleRevert}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-[10px] text-foreground/60 hover:text-secondary cursor-pointer disabled:opacity-40"
              title="Annuler et remettre en attente"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>{loading ? '...' : 'Remettre en attente'}</span>
            </button>
          )}

          {payment.formula === 'without_fba' &&
            payment.fba_verification_status !== 'rejected_supplement_due' && (
              <button
                type="button"
                disabled={loading}
                onClick={handleRejectFba}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary/15 hover:bg-secondary/25 border border-secondary/40 text-secondary text-[10px] font-bold cursor-pointer disabled:opacity-40"
                title="Invalider la licence FBA et réclamer le complément d'assurance"
              >
                <ShieldAlert className="w-2.5 h-2.5" />
                <span>Rejeter FBA</span>
              </button>
            )}
        </div>
      )}
    </div>
  );
}
