'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { FbaVerificationStatus } from '@/types/models';

interface FbaWithoutSectionProps {
  licenseNumber: string;
  onLicenseNumberChange: (value: string) => void;
  waiverAccepted: boolean;
  onWaiverAcceptedChange: (accepted: boolean) => void;
  verificationStatus?: FbaVerificationStatus;
}

export default function FbaWithoutSection({
  licenseNumber,
  onLicenseNumberChange,
  waiverAccepted,
  onWaiverAcceptedChange,
  verificationStatus,
}: FbaWithoutSectionProps) {
  return (
    <div className="p-4 rounded-xl bg-secondary/10 border border-secondary/40 space-y-3 animate-fade-in">
      <div>
        <label className="block text-xs font-mono font-bold text-white uppercase mb-1.5">
          Numéro de licence FBA en cours de validité (Obligatoire) *
        </label>
        <input spellCheck={false}
          type="text"
          value={licenseNumber}
          onChange={(e) => onLicenseNumberChange(e.target.value)}
          placeholder="Ex: FBA-2026-987654"
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-primary uppercase"
          required
        />
      </div>

      {/* Case à cocher légale obligatoire */}
      <label className="p-3 rounded-lg bg-background/80 border border-[#353535] flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={waiverAccepted}
          onChange={(e) => onWaiverAcceptedChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 accent-secondary cursor-pointer shrink-0"
          required
        />
        <span className="text-[11px] font-sans text-foreground/90 leading-relaxed">
          Je certifie disposer d&apos;une licence et assurance FBA valide pour la saison en cours. Je renonce en connaissance de cause à souscrire l&apos;assurance via le Seraing Buggy Club et reconnais qu&apos;en cas de fausse déclaration ou de licence invalide, la responsabilité du club ne pourra en aucun cas être engagée.{' '}
          <strong className="text-secondary">*</strong>
        </span>
      </label>

      {verificationStatus === 'verified' && (
        <div className="p-2.5 rounded-lg bg-primary/15 border border-primary/40 text-primary text-[11px] font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Licence FBA confirmée automatiquement dans le registre fédéral.</span>
        </div>
      )}

      {verificationStatus === 'unverified_pending_review' && (
        <div className="p-2.5 rounded-lg bg-yellow-500/15 border border-yellow-500/40 text-yellow-300 text-[11px] font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Le site fba-rc.be n&apos;a pas répondu : votre numéro de licence sera vérifié ultérieurement par le comité.</span>
        </div>
      )}

      {!verificationStatus || verificationStatus === 'not_applicable' ? (
        <p className="text-[10px] font-mono text-foreground/60 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-secondary shrink-0" />
          <span>Sans licence FBA valide, vous ne serez pas couvert sur la piste du Seraing Buggy Club.</span>
        </p>
      ) : null}
    </div>
  );
}
