'use client';

import React, { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { MemberProfile } from '@/types/models';
import {
  FBA_STATUS_LABELS,
  FbaMemberVerificationStatus,
  isFbaAlertStatus,
} from '@/modules/members/fba/fba-schemas';
import { acknowledgeFbaWarning } from '@/modules/members/fba/fba-ack-actions';

interface FbaAlertBannerProps {
  profile: MemberProfile | null;
  latestSyncAt: string | null;
  paymentRejectedSupplement?: boolean;
  onAcknowledged?: () => void;
}

export default function FbaAlertBanner({
  profile,
  latestSyncAt,
  paymentRejectedSupplement = false,
  onAcknowledged,
}: FbaAlertBannerProps) {
  const [submitting, setSubmitting] = useState(false);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!profile || dismissedLocally || paymentRejectedSupplement) return null;
  if (profile.role !== 'member' && profile.role !== 'referent' && profile.role !== 'admin') {
    return null;
  }

  const rawStatus = profile.fba_verification_status;
  if (!isFbaAlertStatus(rawStatus)) return null;

  const status: FbaMemberVerificationStatus = rawStatus;

  // Réaffichage automatique si le statut a changé OU si un nouveau scan réussi a eu lieu après l'acquittement
  const ackAtMs = profile.fba_warning_ack_at ? Date.parse(profile.fba_warning_ack_at) : 0;
  const latestSyncMs = latestSyncAt ? Date.parse(latestSyncAt) : 0;
  const alreadyAckedCurrentCycle =
    profile.fba_warning_ack_status === status &&
    ackAtMs > 0 &&
    (latestSyncMs === 0 || ackAtMs >= latestSyncMs);

  if (alreadyAckedCurrentCycle) return null;

  const isMissing = status === 'missing_from_registry';

  const handleAck = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    const res = await acknowledgeFbaWarning(status);
    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Impossible d’enregistrer votre confirmation.');
      return;
    }
    setDismissedLocally(true);
    if (onAcknowledged) onAcknowledged();
  };

  return (
    <div
      role="alert"
      className={`p-4 md:p-5 rounded-xl border-2 font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isMissing
          ? 'border-secondary bg-secondary/15 text-white'
          : 'border-yellow-500/50 bg-yellow-500/10 text-white'
      }`}
    >
      <div className="flex items-start gap-3">
        <ShieldAlert
          className={`w-5 h-5 shrink-0 mt-0.5 ${isMissing ? 'text-secondary' : 'text-yellow-400'}`}
        />
        <div className="space-y-1">
          <strong
            className={`font-sans font-bold block text-sm uppercase ${
              isMissing ? 'text-secondary' : 'text-yellow-400'
            }`}
          >
            Attention : Assurance FBA non confirmée ({FBA_STATUS_LABELS[status]})
          </strong>
          <p className="text-foreground/90 text-xs leading-relaxed">
            {isMissing
              ? 'Votre numéro FBA précédemment validé n’apparaît plus sur fba-rc.be. Vous n’êtes actuellement plus identifié comme assuré FBA : merci de régulariser votre situation sous peine d’interdiction de piste décidée par le comité.'
              : 'Votre affiliation FBA n’a pas pu être confirmée automatiquement sur fba-rc.be. Tant qu’elle n’est pas régularisée, vous êtes considéré non assuré FBA et vous vous exposez à une interdiction de piste décidée par le comité.'}
          </p>
          {profile.fba_last_error_detail && (
            <p className="text-[11px] text-foreground/70">{profile.fba_last_error_detail}</p>
          )}
          {errorMsg && <p className="text-[11px] text-secondary">{errorMsg}</p>}
        </div>
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={handleAck}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#454545] text-white font-bold text-[11px] uppercase tracking-wider shrink-0 self-start sm:self-center cursor-pointer disabled:opacity-50"
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
        <span>{submitting ? 'Enregistrement...' : "J'ai pris connaissance"}</span>
      </button>
    </div>
  );
}
