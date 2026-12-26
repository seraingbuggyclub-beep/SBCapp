'use client';

import React from 'react';
import { Calendar, Info } from 'lucide-react';

interface TreasuryDiscountSectionProps {
  discountEnabled: boolean;
  onChangeDiscountEnabled: (val: boolean) => void;
  discountLabel: string;
  onChangeDiscountLabel: (val: string) => void;
  discountAmount: number;
  onChangeDiscountAmount: (val: number) => void;
  discountStartDate: string;
  onChangeDiscountStartDate: (val: string) => void;
  discountEndDate: string;
  onChangeDiscountEndDate: (val: string) => void;
  applyToFbaClub: boolean;
  onChangeApplyToFbaClub: (val: boolean) => void;
  applyToWithoutFba: boolean;
  onChangeApplyToWithoutFba: (val: boolean) => void;
}

export default function TreasuryDiscountSection({
  discountEnabled,
  onChangeDiscountEnabled,
  discountLabel,
  onChangeDiscountLabel,
  discountAmount,
  onChangeDiscountAmount,
  discountStartDate,
  onChangeDiscountStartDate,
  discountEndDate,
  onChangeDiscountEndDate,
  applyToFbaClub,
  onChangeApplyToFbaClub,
  applyToWithoutFba,
  onChangeApplyToWithoutFba,
}: TreasuryDiscountSectionProps) {
  return (
    <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-4">
      <div className="flex items-center justify-between border-b border-[#353535] pb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary" />
          <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
            Réduction Saisonnière Programmée
          </h3>
        </div>

        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={discountEnabled}
            onChange={(e) => onChangeDiscountEnabled(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
          <span className="ml-2 text-xs font-mono text-white">
            {discountEnabled ? 'Active' : 'Désactivée'}
          </span>
        </label>
      </div>

      {discountEnabled && (
        <div className="space-y-4 animate-fade-in font-mono text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-foreground/70 block">Libellé de la promotion :</label>
              <input spellCheck={true} lang="fr"
                type="text"
                value={discountLabel}
                onChange={(e) => onChangeDiscountLabel(e.target.value)}
                placeholder="Ex: Offre Spéciale Mi-Saison"
                className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-foreground/70 block">Montant déduit (€) :</label>
              <input
                type="number"
                min="0"
                step="0.50"
                value={discountAmount}
                onChange={(e) => onChangeDiscountAmount(Math.max(0, Number(e.target.value)))}
                className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-foreground/70 block">Période d&apos;application :</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={discountStartDate}
                  onChange={(e) => onChangeDiscountStartDate(e.target.value)}
                  className="w-1/2 bg-background border border-[#353535] rounded px-2 py-1.5 text-xs text-white"
                  title="Date de début"
                />
                <input
                  type="date"
                  value={discountEndDate}
                  onChange={(e) => onChangeDiscountEndDate(e.target.value)}
                  className="w-1/2 bg-background border border-[#353535] rounded px-2 py-1.5 text-xs text-white"
                  title="Date de fin"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#353535]/70 space-y-2.5">
            <span className="text-[11px] uppercase text-foreground/60 block">
              Formules éligibles à la réduction :
            </span>
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-6">
              <label className="inline-flex items-center gap-2 cursor-pointer text-white select-none">
                <input
                  type="checkbox"
                  checked={applyToFbaClub}
                  onChange={(e) => onChangeApplyToFbaClub(e.target.checked)}
                  className="w-4 h-4 accent-primary cursor-pointer"
                />
                <span>Appliquer sur Cotisation + Assurance FBA</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-white select-none">
                <input
                  type="checkbox"
                  checked={applyToWithoutFba}
                  onChange={(e) => onChangeApplyToWithoutFba(e.target.checked)}
                  className="w-4 h-4 accent-primary cursor-pointer"
                />
                <span>Appliquer sur Cotisation Seule / Sans FBA</span>
              </label>
            </div>

            <div className="flex items-start gap-2 text-[11px] text-foreground/55 pt-1">
              <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
              <span>
                Les tarifs spéciaux sur-mesure (Famille, Bénévole, etc.) sont toujours exclus de la réduction saisonnière.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
