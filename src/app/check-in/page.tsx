'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import { getMemberActivePresence } from '@/modules/presence/actions';
import { getActiveEvents, getMemberRegistrations } from '@/modules/events/actions';
import { getProfileAccess } from '@/modules/members/utils/profile-access';
import CheckInToggle from '@/modules/presence/components/CheckInToggle';
import AutoScanBanner from '@/modules/presence/components/AutoScanBanner';
import FbaDisclaimer from '@/modules/presence/components/FbaDisclaimer';
import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { PresenceSession } from '@/types/models';

export default function CheckInPage() {
  const { user, profile, loading: authLoading, hasAcceptedAgreements, roiNeedsRevalidation } = useAuth();
  const { simulatedProfile } = useSimulation();
  const effectiveProfile = simulatedProfile || profile;
  const activeUserId = simulatedProfile?.id || user?.id;
  const access = getProfileAccess(effectiveProfile);
  const [activePresence, setActivePresence] = useState<PresenceSession | null>(null);
  const [presenceLoading, setPresenceLoading] = useState(true);
  const [raceDayLockReason, setRaceDayLockReason] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchPresenceAndRaceRule() {
      if (activeUserId && access.canAccessCheckIn) {
        setPresenceLoading(true);
        const today = new Date().toISOString().split('T')[0];
        const [{ data: presData }, { data: eventsData }, { data: regsData }] = await Promise.all([
          simulatedProfile ? Promise.resolve({ data: null }) : getMemberActivePresence(activeUserId),
          getActiveEvents(),
          getMemberRegistrations(activeUserId),
        ]);

        if (!isMounted) return;
        setActivePresence((presData as PresenceSession) || null);

        const todayRaces = (eventsData || []).filter(
          (e) =>
            e.event_date === today &&
            e.status === 'open' &&
            (e.event_type === 'sbc_race' || e.event_type === 'belgian_championship')
        );

        if (!access.isStaff) {
          if (todayRaces.length > 0) {
            const raceIds = new Set(todayRaces.map((r) => r.id));
            const hasTodayReg = (regsData || []).some(
              (reg: { event_id: string; payment_status?: string }) =>
                raceIds.has(reg.event_id) && reg.payment_status !== 'cancelled'
            );
            setRaceDayLockReason(
              hasTodayReg
                ? null
                : "Une course officielle a lieu aujourd'hui. L'accès piste est réservé aux pilotes inscrits à l'événement du jour."
            );
          } else if (access.isDailyMember) {
            setRaceDayLockReason(
              "Le check-in piste libre est réservé aux membres annuels. Votre compte One Day donne accès uniquement les jours de course sur inscription."
            );
          } else {
            setRaceDayLockReason(null);
          }
        } else {
          setRaceDayLockReason(null);
        }

        setPresenceLoading(false);
      } else {
        if (isMounted) {
          setActivePresence(null);
          setRaceDayLockReason(null);
          setPresenceLoading(false);
        }
      }
    }

    fetchPresenceAndRaceRule();
    return () => { isMounted = false; };
  }, [activeUserId, simulatedProfile, access.canAccessCheckIn, access.isStaff, access.isDailyMember]);

  if (authLoading || (activeUserId && access.canAccessCheckIn && presenceLoading)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-100 gap-2 font-mono text-xs">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Chargement du module de présence...</span>
      </div>
    );
  }

  // Non connecté
  if (!user && !simulatedProfile) {
    return (
      <div className="max-w-md mx-auto py-10 space-y-6 text-center">
        <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535]">
          <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center mx-auto mb-4 border border-[#353535] text-primary">
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
            Connexion Requise
          </h3>
          <p className="text-xs text-foreground/60 leading-relaxed mb-6 font-mono">
            Vous devez être connecté avec votre compte pilote pour vous enregistrer sur site.
          </p>
          <Link href="/dashboard" className="premium-btn text-xs w-full flex items-center justify-center">
            <span className="transform skew-x-8">Accéder à la connexion</span>
          </Link>
        </div>
        <FbaDisclaimer />
      </div>
    );
  }

  // Visiteur buvette uniquement -> Blocage strict
  if (effectiveProfile && access.isVisitor) {
    return (
      <div className="max-w-md mx-auto py-10 space-y-6 text-center">
        <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535]">
          <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center mx-auto mb-4 border border-[#353535] text-secondary">
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
            Accès Piste Réservé aux Pilotes
          </h3>
          <p className="text-xs text-foreground/60 leading-relaxed mb-6 font-mono">
            Votre compte Visiteur est dédié à la buvette et ne permet pas l&apos;enregistrement sur site.
          </p>
          <Link href="/dashboard" className="premium-btn text-xs w-full flex items-center justify-center">
            <span className="transform skew-x-8">Retour à mon espace</span>
          </Link>
        </div>
      </div>
    );
  }

  // Engagements ROI / Assurance non acceptés -> Blocage strict
  const hasAgreements = simulatedProfile
    ? Boolean(simulatedProfile.roi_accepted && simulatedProfile.insurance_ack)
    : hasAcceptedAgreements;
  if (!hasAgreements) {
    const targetHref = roiNeedsRevalidation && !simulatedProfile ? '/documents/roi' : '/dashboard#engagements-section';
    const buttonLabel = roiNeedsRevalidation && !simulatedProfile
      ? 'Lire et revalider le ROI'
      : 'Valider mes engagements sur le Dashboard';
    return (
      <div className="max-w-md mx-auto py-10 space-y-6 text-center">
        <div className="premium-card p-6 md:p-8 rounded-lg border-2 border-secondary bg-secondary/10 shadow-[0_0_30px_rgba(255,50,0,0.2)]">
          <div className="w-12 h-12 rounded-full bg-secondary/20 flex items-center justify-center mx-auto mb-4 border border-secondary text-secondary">
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
            Engagements Obligatoires Requis
          </h3>
          <p className="text-xs text-foreground/80 leading-relaxed mb-6 font-mono">
            {roiNeedsRevalidation && !simulatedProfile
              ? 'Une nouvelle version du Règlement d\u2019Ordre Intérieur (ROI) a été publiée. Vous devez la revalider avant d\u2019effectuer un check-in piste.'
              : <>Pour être couvert par l&apos;assurance FBA et activer l&apos;enregistrement de présence, vous devez obligatoirement accepter le <strong>Règlement d&apos;Ordre Intérieur (ROI)</strong> et les <strong>conditions d&apos;assurance FBA</strong> sur votre profil.</>}
          </p>
          <Link href={targetHref} className="premium-btn text-xs w-full flex items-center justify-center">
            <span className="transform skew-x-8">{buttonLabel}</span>
          </Link>
        </div>
        <FbaDisclaimer />
      </div>
    );
  }

  // Cotisation non en règle (membre annuel non payé)
  if (!access.canAccessCheckIn) {
    return (
      <div className="max-w-md mx-auto py-10 space-y-6 text-center">
        <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535]">
          <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center mx-auto mb-4 border border-[#353535] text-secondary">
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
            Cotisation Non Acquittée
          </h3>
          <p className="text-xs text-foreground/60 leading-relaxed mb-6 font-mono">
            Ta cotisation n&apos;est pas encore en ordre pour cette saison. Pense à la régler pour pointer ta présence à la piste !
          </p>
          <Link href="/dashboard" className="premium-btn text-xs w-full flex items-center justify-center">
            <span className="transform skew-x-8">Accéder à mon Espace Pilote</span>
          </Link>
        </div>
        <FbaDisclaimer />
      </div>
    );
  }

  // Règle jour de course / One Day hors course
  if (raceDayLockReason) {
    return (
      <div className="max-w-md mx-auto py-10 space-y-6 text-center">
        <div className="premium-card p-6 md:p-8 rounded-lg border border-primary/40">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4 border border-primary/30 text-primary">
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white mb-2">
            Accès Piste Restreint
          </h3>
          <p className="text-xs text-foreground/75 leading-relaxed mb-6 font-mono">
            {raceDayLockReason}
          </p>
          <Link href="/events" className="premium-btn text-xs w-full flex items-center justify-center">
            <span className="transform skew-x-8">Voir les courses du club</span>
          </Link>
        </div>
        <FbaDisclaimer />
      </div>
    );
  }

  // En ordre -> Afficher le module de présence complet
  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4 px-4 sm:px-0">
      {/* Header */}
      <div className="flex flex-col items-center text-center sm:flex-row sm:items-center sm:justify-between sm:text-left gap-3 border-b border-[#353535] pb-4">
        <div className="px-1">
          <h1 className="font-anybody font-black text-2xl md:text-3xl uppercase tracking-tight sport-skew text-white px-1">
            Enregistrement <span className="text-primary">Sur Site</span>
          </h1>
          <p className="text-xs text-foreground/50 font-mono mt-1">
            Pilote : {effectiveProfile?.first_name} {effectiveProfile?.last_name} • Licence: {effectiveProfile?.license_number || 'Non encodée'}
          </p>
        </div>
        <div className="flex items-center gap-1 bg-success/15 border border-success/30 px-3 py-1 rounded text-[10px] text-success font-mono font-bold uppercase tracking-wider shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-success animate-ping shrink-0" />
          Radar FBA Actif
        </div>
      </div>

      {/* Scan QR Code (?auto=1) */}
      <Suspense fallback={null}>
        <AutoScanBanner
          memberId={activeUserId || ''}
          onValidated={(session) => {
            if (session) setActivePresence(session);
          }}
        />
      </Suspense>

      {/* Mandatory disclaimer */}
      <FbaDisclaimer />

      {/* Module principal check-in complet */}
      <CheckInToggle memberId={activeUserId || ''} initialPresence={activePresence} />
    </div>
  );
}
