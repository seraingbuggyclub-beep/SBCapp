'use client';

import React from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import FbaDisclaimer from '@/modules/presence/components/FbaDisclaimer';

export function VisitorEventsGuard() {
  return (
    <div className="max-w-md mx-auto py-10 space-y-6 text-center">
      <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535]">
        <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center mx-auto mb-4 border border-[#353535] text-secondary">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
          Espace Courses Réservé aux Pilotes
        </h3>
        <p className="text-xs text-foreground/60 leading-relaxed mb-6 font-mono">
          Votre compte Visiteur est dédié à la buvette. Passez en compte Membre Annuel depuis votre espace pour participer aux courses du club.
        </p>
        <Link href="/dashboard" className="premium-btn text-xs w-full flex items-center justify-center">
          <span className="transform skew-x-8">Retour à mon espace</span>
        </Link>
      </div>
    </div>
  );
}

interface AgreementsEventsGuardProps {
  roiNeedsRevalidation: boolean;
  isSimulated: boolean;
}

export function AgreementsEventsGuard({
  roiNeedsRevalidation,
  isSimulated,
}: AgreementsEventsGuardProps) {
  const targetHref =
    roiNeedsRevalidation && !isSimulated ? '/documents/roi' : '/dashboard#engagements-section';
  const buttonLabel =
    roiNeedsRevalidation && !isSimulated
      ? 'Lire et revalider le ROI'
      : 'Valider mes engagements sur le Dashboard';

  return (
    <div className="max-w-md mx-auto py-10 space-y-6 text-center">
      <div className="premium-card p-6 md:p-8 rounded-lg border-2 border-secondary bg-secondary/10 shadow-[0_0_30px_rgba(255,50,0,0.2)]">
        <div className="w-12 h-12 rounded-full bg-secondary/20 flex items-center justify-center mx-auto mb-4 border border-secondary text-secondary">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
          Inscriptions Verrouillées
        </h3>
        <p className="text-xs text-foreground/80 leading-relaxed mb-6 font-mono">
          {roiNeedsRevalidation && !isSimulated ? (
            "Une nouvelle version du Règlement d'Ordre Intérieur (ROI) a été publiée. Vous devez la revalider avant de vous inscrire à une course."
          ) : (
            <>
              Pour vous inscrire aux courses officielles du club, vous devez obligatoirement accepter le{' '}
              <strong>Règlement d&apos;Ordre Intérieur (ROI)</strong> et l&apos;
              <strong>Assurance FBA</strong> sur votre profil pilote.
            </>
          )}
        </p>
        <Link href={targetHref} className="premium-btn text-xs w-full flex items-center justify-center">
          <span className="transform skew-x-8">{buttonLabel}</span>
        </Link>
      </div>

      <FbaDisclaimer />
    </div>
  );
}

export function MembershipEventsGuard() {
  return (
    <div className="max-w-md mx-auto py-10 space-y-6 text-center">
      <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535]">
        <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center mx-auto mb-4 border border-[#353535] text-secondary">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
          Cotisation Non Acquittée
        </h3>
        <p className="text-xs text-foreground/60 leading-relaxed mb-6 font-mono">
          Les inscriptions aux courses du club nécessitent une cotisation annuelle ou journalière valide.
        </p>
        <Link href="/dashboard" className="premium-btn text-xs w-full flex items-center justify-center">
          <span className="transform skew-x-8">Accéder à mon Espace Pilote</span>
        </Link>
      </div>
      <FbaDisclaimer />
    </div>
  );
}
