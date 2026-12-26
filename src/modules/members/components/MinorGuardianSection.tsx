'use client';

import React from 'react';
import { ShieldAlert, User, Mail } from 'lucide-react';
import { calculateAge, isUnderDigitalConsentAge } from '../utils/age';

interface MinorGuardianSectionProps {
  birthDate: string;
  guardianName: string;
  guardianEmail: string;
  guardianConsent: boolean;
  onGuardianNameChange: (val: string) => void;
  onGuardianEmailChange: (val: string) => void;
  onGuardianConsentChange: (val: boolean) => void;
}

/**
 * Encart d'autorisation parentale obligatoire pour les pilotes mineurs (< 18 ans)
 * et rappel du seuil belge de consentement numérique (< 13 ans).
 */
export default function MinorGuardianSection({
  birthDate,
  guardianName,
  guardianEmail,
  guardianConsent,
  onGuardianNameChange,
  onGuardianEmailChange,
  onGuardianConsentChange,
}: MinorGuardianSectionProps) {
  const age = calculateAge(birthDate);
  if (age === null || age >= 18) return null;

  const under13 = isUnderDigitalConsentAge(birthDate);

  return (
    <div className="p-4 rounded-lg border border-primary/40 bg-primary/10 space-y-3 mt-3">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-xs font-anybody font-bold uppercase tracking-wider text-primary">
            Pilote Mineur ({age} ans) — Autorisation Parentale Requise
          </h4>
          <p className="text-[11px] font-sans text-foreground/80 leading-relaxed">
            {under13
              ? "Conformément au RGPD et à la législation belge (seuil numérique de 13 ans), le consentement du titulaire de l'autorité parentale est strictement obligatoire."
              : "Le pilote étant âgé de moins de 18 ans, les coordonnées et l'autorisation d'un représentant légal sont requises. La visibilité publique sur la piste est désactivée par défaut."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/60 mb-1">
            Nom complet du représentant légal *
          </label>
          <div className="relative">
            <User className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-foreground/40 pointer-events-none" />
            <input spellCheck={false}
              type="text"
              required
              value={guardianName}
              onChange={(e) => onGuardianNameChange(e.target.value)}
              placeholder="Prénom et Nom du parent/tuteur"
              className="w-full bg-background border border-[#353535] rounded pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary font-sans"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/60 mb-1">
            Email du représentant légal *
          </label>
          <div className="relative">
            <Mail className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-foreground/40 pointer-events-none" />
            <input spellCheck={false}
              type="email"
              required
              value={guardianEmail}
              onChange={(e) => onGuardianEmailChange(e.target.value)}
              placeholder="parent@exemple.be"
              className="w-full bg-background border border-[#353535] rounded pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary font-mono"
            />
          </div>
        </div>
      </div>

      <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
        <input
          type="checkbox"
          required
          checked={guardianConsent}
          onChange={(e) => onGuardianConsentChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 bg-background border border-[#353535] rounded checked:bg-primary accent-primary cursor-pointer shrink-0"
        />
        <span className="text-[11px] font-sans text-foreground/90 leading-snug">
          En tant que représentant légal, j&apos;autorise l&apos;inscription du mineur au Seraing Buggy Club ASBL et le traitement de ses données conformément au RGPD. *
        </span>
      </label>
    </div>
  );
}
