'use client';

import React from 'react';
import { Ghost, CheckCircle2, Shield, UserCheck } from 'lucide-react';
import { MemberProfile } from '@/types/models';
import { SIMULATION_PRESETS } from '../simulation-presets';

interface PermissionsTabProps {
  simulatedProfile: MemberProfile | null;
  currentUserProfile?: MemberProfile | null;
  isSuperAdmin?: boolean;
  onSetSimulatedProfile: (profile: MemberProfile | null) => void;
}

export default function PermissionsTab({
  simulatedProfile,
  onSetSimulatedProfile,
}: PermissionsTabProps) {
  return (
    <div className="space-y-6">
      <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535] space-y-4">
        <div className="flex items-center justify-between border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2">
            <Ghost className="w-5 h-5 text-primary" />
            <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white">
              Simulateur de Rôles &amp; Permissions
            </h3>
          </div>
          {simulatedProfile && (
            <span className="px-2.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-mono text-[10px] uppercase font-bold animate-pulse">
              Simulation Active
            </span>
          )}
        </div>

        <p className="text-xs text-foreground/60 font-mono leading-relaxed">
          Testez l&apos;application sous la perspective d&apos;un profil cible sans altérer la base de données.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {SIMULATION_PRESETS.map((opt) => {
            const isSelected =
              (opt.profile === null && simulatedProfile === null) ||
              (opt.profile !== null && simulatedProfile?.id === opt.profile.id);

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetSimulatedProfile(opt.profile)}
                className={`p-4 rounded-lg text-left border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-primary/10 border-primary shadow-[inset_0_0_15px_rgba(255,110,0,0.15)] ring-1 ring-primary'
                    : 'bg-surface border-[#353535] hover:bg-surface-high hover:border-[#454545]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-anybody font-black text-xs uppercase sport-skew text-white">
                      {opt.label}
                    </span>
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
                  </div>
                  <p className="text-[10px] text-foreground/50 font-mono leading-relaxed mt-1">
                    {opt.description}
                  </p>
                </div>

                <div className="pt-2 mt-2 border-t border-[#353535]/40 text-[9px] font-mono text-primary uppercase font-bold">
                  {isSelected ? 'Actif' : 'Cliquer pour tester'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="premium-card p-6 rounded-lg border border-[#353535] space-y-3 font-mono text-xs">
          <h4 className="font-anybody font-black text-sm uppercase sport-skew text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" /> Hiérarchie des Rôles ASBL
          </h4>
          <ul className="space-y-2 text-foreground/70 text-[11px]">
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-primary block font-sans uppercase">Admin &amp; Référent</strong>
              Gestion du club, validation des cotisations, courses, pistes et terminal POS buvette.
            </li>
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-white block font-sans uppercase">Membre Annuel (member)</strong>
              Accès complet une fois la cotisation validée : cadenas, piste, courses et buvette (ardoise autorisée).
            </li>
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-white block font-sans uppercase">One Day (daily_member)</strong>
              Courses et buvette (zéro découvert). Pas de cadenas ni de piste libre hors jour de course inscrit.
            </li>
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-white block font-sans uppercase">Visiteur Buvette (visitor)</strong>
              Accès buvette uniquement (QR Code et self-service sans découvert) après validation du bureau.
            </li>
          </ul>
        </div>

        <div className="premium-card p-6 rounded-lg border border-[#353535] space-y-3 font-mono text-xs">
          <h4 className="font-anybody font-black text-sm uppercase sport-skew text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-success" /> Statuts de Cotisation &amp; Validation
          </h4>
          <ul className="space-y-2 text-foreground/70 text-[11px]">
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-success block font-sans uppercase">Membre Annuel en ordre (paid)</strong>
              Cotisation annuelle validée par le trésorier. Accès complet au terrain, cadenas et assurance FBA.
            </li>
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-primary block font-sans uppercase">One Day / Visiteur validé (buvette active)</strong>
              Compte validé par le bureau. Accès au QR Code buvette (et aux courses pour One Day), sans découvert.
            </li>
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-yellow-400 block font-sans uppercase">En attente (pending)</strong>
              Compte créé en attente de validation humaine par le bureau ou le trésorier.
            </li>
            <li className="p-2 rounded bg-surface border border-[#353535]">
              <strong className="text-secondary block font-sans uppercase">Expiré (expired)</strong>
              Saison échue sans renouvellement. Accès cadenas, piste et courses verrouillés.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
