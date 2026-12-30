'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Lock, MapPin, ShieldCheck, Trophy } from 'lucide-react';
import SupplementDueBanner from '@/modules/payments/components/SupplementDueBanner';
import FbaAlertBanner from '@/modules/members/components/FbaAlertBanner';
import { MemberProfile, MembershipPaymentItem } from '@/types/models';

interface DashboardBannersAndHeaderProps {
  effectiveProfile: MemberProfile | null;
  userEmail: string | null | undefined;
  isPaid: boolean;
  hasAgreements: boolean;
  memberPayment: MembershipPaymentItem | null;
  latestFbaSyncAt?: string | null;
  onFbaWarningAcknowledged?: () => void;
  onOpenPayment: (forPendingYear: boolean) => void;
}

export default function DashboardBannersAndHeader({
  effectiveProfile,
  userEmail,
  isPaid,
  hasAgreements,
  memberPayment,
  latestFbaSyncAt = null,
  onFbaWarningAcknowledged,
  onOpenPayment,
}: DashboardBannersAndHeaderProps) {
  return (
    <>
      {/* Bannière de blocage si engagements non acceptés */}
      {!hasAgreements && (
        <div className="p-4 md:p-5 rounded-lg border-2 border-secondary bg-secondary/15 text-white font-mono text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0_0_30px_rgba(255,50,0,0.2)] animate-pulse">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-secondary shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <strong className="text-secondary font-bold block text-sm font-sans uppercase break-words">
                Accès Piste & Courses Verrouillé
              </strong>
              <span className="text-foreground/90 text-xs break-words">
                Vous devez obligatoirement valider le{' '}
                <strong>Règlement d&apos;Ordre Intérieur (ROI)</strong> et l&apos;
                <strong>Assurance FBA</strong> ci-dessous pour débloquer votre accès au terrain et
                aux inscriptions.
              </span>
            </div>
          </div>
          <a
            href="#engagements-section"
            className="px-3 py-1.5 rounded bg-secondary hover:bg-secondary/80 text-white font-bold text-[11px] shrink-0 uppercase tracking-wider transition-colors"
          >
            Valider
          </a>
        </div>
      )}

      {/* Avertissement automatique FBA (licence invalide, introuvable ou disparue) */}
      <FbaAlertBanner
        profile={effectiveProfile}
        latestSyncAt={latestFbaSyncAt}
        paymentRejectedSupplement={
          memberPayment?.fba_verification_status === 'rejected_supplement_due'
        }
        onAcknowledged={onFbaWarningAcknowledged}
      />

      {/* Bannière dédiée si complément d'assurance FBA réclamé par le comité */}
      {memberPayment?.fba_verification_status === 'rejected_supplement_due' ? (
        <SupplementDueBanner
          supplementAmount={
            memberPayment.validated_at
              ? Number(memberPayment.supplement_amount || 10)
              : Number(memberPayment.amount || 0) + Number(memberPayment.supplement_amount || 10)
          }
          onOpenModal={() => onOpenPayment(false)}
        />
      ) : (
        !isPaid && (
          <div className="p-4 md:p-5 rounded-xl border-2 border-yellow-500/40 bg-yellow-500/10 text-white font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_30px_rgba(234,179,8,0.15)] animate-fade-in">
            <div className="flex items-start sm:items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <strong className="text-yellow-400 font-bold block text-sm font-sans uppercase">
                  Cotisation Annuelle en Attente
                </strong>
                <span className="text-foreground/85 text-xs">
                  Réglez votre cotisation pour déverrouiller le code cadenas du portail, activer
                  votre assurance FBA et obtenir votre Pass Pilote actif (QR Code Blanc).
                </span>
              </div>
            </div>
            <button
              onClick={() => onOpenPayment(true)}
              className="px-4 py-2.5 rounded-lg bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer shrink-0 self-start sm:self-center"
            >
              <span className="transform skew-x-8">Régler ma cotisation</span>
            </button>
          </div>
        )
      )}

      {/* Header Cockpit Pilote avec Boutons d'Action Rapide */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6 border-b border-[#353535] pb-6 min-w-0">
        <div className="min-w-0">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div
              className={`w-3 h-3 rounded-full shrink-0 mt-2 sm:mt-0 ${
                hasAgreements ? 'bg-primary' : 'bg-secondary'
              } animate-pulse`}
            />
            <h1 className="font-anybody font-black text-xl sm:text-3xl uppercase tracking-tight sport-skew text-white break-words min-w-0 px-0.5">
              Cockpit Pilote :{' '}
              <span className="text-primary">
                {effectiveProfile?.first_name} {effectiveProfile?.last_name}
              </span>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-mono text-foreground/50 mt-2 min-w-0">
            <span className="break-all sm:break-normal">{userEmail || effectiveProfile?.email}</span>
            <span className="hidden sm:inline">•</span>
            <span className="whitespace-nowrap">
              Licence FBA :{' '}
              <strong className="text-white">
                {effectiveProfile?.fba_license_number ||
                  effectiveProfile?.license_number ||
                  'Non renseignée'}
              </strong>
            </span>
            <span className="hidden sm:inline">•</span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${
                isPaid
                  ? 'bg-success/15 text-success border-success/30'
                  : effectiveProfile?.payment_status === 'expired'
                  ? 'bg-secondary/15 text-secondary border-secondary/30'
                  : 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              <span>
                {isPaid
                  ? 'Cotisation en ordre'
                  : effectiveProfile?.payment_status === 'expired'
                  ? 'Cotisation expirée'
                  : 'Cotisation en attente'}
              </span>
            </span>
          </div>
        </div>

        {/* Boutons d'actions rapides */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto">
          {hasAgreements ? (
            <>
              <Link
                href="/events"
                className="premium-btn text-xs px-4 sm:px-5 py-2.5 flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,110,0,0.25)] cursor-pointer"
              >
                <Trophy className="w-4 h-4 shrink-0" />
                <span className="transform skew-x-8">S&apos;inscrire à une course</span>
              </Link>

              <Link
                href="/check-in"
                className="px-4 sm:px-5 py-2.5 rounded bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-xs font-anybody font-bold uppercase tracking-wider text-white flex items-center justify-center gap-2 transition-all cursor-pointer sport-skew"
              >
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                <span className="transform skew-x-8">S&apos;enregistrer sur site</span>
              </Link>
            </>
          ) : (
            <div className="p-2.5 rounded bg-secondary/10 border border-secondary/30 text-secondary text-xs font-mono flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span>Actions bloquées (Engagements requis)</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
