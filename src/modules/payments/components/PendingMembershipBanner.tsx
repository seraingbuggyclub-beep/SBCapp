'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, QrCode, XCircle } from 'lucide-react';
import { cancelMyPendingMembershipPayment } from '../cancel-action';

interface PendingMembershipBannerProps {
  year: number;
  onOpenPayment?: () => void;
  onCancelled?: () => void | Promise<void>;
}

export default function PendingMembershipBanner({
  year,
  onOpenPayment,
  onCancelled,
}: PendingMembershipBannerProps) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCancel = async () => {
    const confirmed = window.confirm(
      `Annuler votre demande d'adhésion ${year} ?\nVotre compte buvette et votre solde éventuel resteront intacts.`
    );
    if (!confirmed) return;

    setCancelling(true);
    setErrorMsg(null);
    const res = await cancelMyPendingMembershipPayment(year);
    setCancelling(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Impossible d\'annuler la demande.');
      return;
    }

    if (onCancelled) {
      await onCancelled();
    }
    router.refresh();
  };

  return (
    <div className="p-4 sm:p-5 rounded-xl border-2 border-amber-500/45 bg-amber-500/10 text-white font-mono text-xs space-y-3 shadow-[0_0_24px_rgba(245,158,11,0.12)]">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <strong className="text-amber-300 font-bold block text-sm font-sans uppercase">
            Votre demande d&apos;adhésion {year} est en attente : le paiement n&apos;est pas encore arrivé.
          </strong>
          <p className="text-foreground/85 leading-relaxed">
            Merci de vérifier que le virement a bien été effectué (vous pouvez aussi scanner le QR code SEPA ci-dessous), ou d&apos;annuler votre demande si vous ne souhaitez plus devenir membre.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-[11px]">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {onOpenPayment ? (
          <button
            type="button"
            onClick={onOpenPayment}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-black font-anybody font-black uppercase text-[11px] tracking-wider hover:bg-primary/90 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Payer / Voir le QR code SEPA</span>
          </button>
        ) : (
          <Link
            href={`/dashboard?renew=${year}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-black font-anybody font-black uppercase text-[11px] tracking-wider hover:bg-primary/90"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Payer / Voir le QR code SEPA</span>
          </Link>
        )}

        <button
          type="button"
          disabled={cancelling}
          onClick={handleCancel}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-surface hover:bg-secondary/20 border border-[#353535] hover:border-secondary/50 text-foreground/85 hover:text-secondary font-bold uppercase text-[11px] cursor-pointer disabled:opacity-50"
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>{cancelling ? 'Annulation...' : 'Annuler ma demande'}</span>
        </button>
      </div>
    </div>
  );
}
