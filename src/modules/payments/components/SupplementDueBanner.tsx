'use client';

import React from 'react';
import { ShieldAlert, CreditCard } from 'lucide-react';

interface SupplementDueBannerProps {
  supplementAmount: number;
  onOpenModal: () => void;
}

export default function SupplementDueBanner({
  supplementAmount,
  onOpenModal,
}: SupplementDueBannerProps) {
  return (
    <div className="p-4 md:p-5 rounded-xl border-2 border-secondary/60 bg-secondary/15 text-white font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_25px_rgba(255,50,0,0.2)]">
      <div className="flex items-start sm:items-center gap-3">
        <ShieldAlert className="w-5 h-5 text-secondary shrink-0 mt-0.5 sm:mt-0" />
        <div>
          <strong className="text-secondary font-bold block text-sm font-sans uppercase">
            Licence FBA non validée par le comité : complément d&apos;assurance de {supplementAmount.toFixed(2)} € requis
          </strong>
          <span className="text-foreground/85 text-xs">
            Votre licence FBA n&apos;a pas pu être confirmée. Réglez le complément d&apos;assurance club pour activer votre couverture FBA et votre Pass Pilote Blanc.
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenModal}
        className="px-4 py-2.5 rounded-lg bg-secondary text-white font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-primary hover:text-black transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer shrink-0 self-start sm:self-center flex items-center gap-1.5"
      >
        <CreditCard className="w-3.5 h-3.5 transform skew-x-8" />
        <span className="transform skew-x-8">Régler le complément ({supplementAmount.toFixed(2)} €)</span>
      </button>
    </div>
  );
}
