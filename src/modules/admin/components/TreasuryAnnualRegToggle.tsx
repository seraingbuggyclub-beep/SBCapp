'use client';

import React from 'react';
import { UserPlus, Lock, CheckCircle2 } from 'lucide-react';

interface TreasuryAnnualRegToggleProps {
  year: number;
  isOpen: boolean;
  onChange: (isOpen: boolean) => void;
}

export default function TreasuryAnnualRegToggle({
  year,
  isOpen,
  onChange,
}: TreasuryAnnualRegToggleProps) {
  return (
    <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-3 font-mono text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <UserPlus className="w-4 h-4 text-primary shrink-0" />
          <span className="font-anybody font-bold text-sm uppercase tracking-wider text-white">
            Inscriptions &laquo; Membre Annuel &raquo; ({year})
          </span>

          {isOpen ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/15 border border-green-500/40 text-green-400 text-[10px] font-bold">
              <CheckCircle2 className="w-3 h-3" />
              Ouvertes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-800 border border-[#353535] text-foreground/60 text-[10px]">
              <Lock className="w-3 h-3" />
              Fermées
            </span>
          )}
        </div>

        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={isOpen}
            onChange={(e) => onChange(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
          <span className="ml-2 text-xs font-mono text-white">
            {isOpen ? 'Ouvertes' : 'Fermées'}
          </span>
        </label>
      </div>

      <p className="text-[11px] text-foreground/60 leading-relaxed">
        {isOpen
          ? 'Les nouveaux inscrits peuvent sélectionner la formule Membre Annuel. Leur rôle reste Visiteur jusqu’à validation du paiement.'
          : 'L’onglet Membre Annuel est masqué sur le formulaire d’inscription et bloqué côté serveur. Les inscriptions One Day et Visiteur restent accessibles.'}
      </p>
    </div>
  );
}
