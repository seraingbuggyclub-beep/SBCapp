'use client';

import React from 'react';
import { Tag } from 'lucide-react';
import TreasuryPreregistrationToggle from './TreasuryPreregistrationToggle';

export interface YearBaseRates {
  priceWithFba: number;
  priceWithoutFba: number;
  belgianChampionshipFee: number;
}

interface TreasuryPricingSectionProps {
  currentYear: number;
  currentRates: YearBaseRates;
  onChangeCurrentRates: (rates: YearBaseRates) => void;
  nextRates: YearBaseRates;
  onChangeNextRates: (rates: YearBaseRates) => void;
  nextPreregistrationStartDate: string;
  onChangeNextPreregistrationDate: (date: string) => void;
}

function RatesInputsGrid({
  rates,
  onChange,
}: {
  rates: YearBaseRates;
  onChange: (rates: YearBaseRates) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Cotisation + Assurance FBA (€) :</label>
        <input
          type="number"
          step="0.50"
          value={rates.priceWithFba}
          onChange={(e) => onChange({ ...rates, priceWithFba: Number(e.target.value) })}
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Tarif standard comprenant la couverture FBA du club</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Cotisation Seule / Sans FBA (€) :</label>
        <input
          type="number"
          step="0.50"
          value={rates.priceWithoutFba}
          onChange={(e) => onChange({ ...rates, priceWithoutFba: Number(e.target.value) })}
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Obligation pour le pilote de renseigner sa licence FBA valide</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Supplément Championnat Belgique (€) :</label>
        <input
          type="number"
          step="0.50"
          value={rates.belgianChampionshipFee}
          onChange={(e) => onChange({ ...rates, belgianChampionshipFee: Number(e.target.value) })}
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Option supplémentaire inscription classement national</span>
      </div>
    </div>
  );
}

export default function TreasuryPricingSection({
  currentYear,
  currentRates,
  onChangeCurrentRates,
  nextRates,
  onChangeNextRates,
  nextPreregistrationStartDate,
  onChangeNextPreregistrationDate,
}: TreasuryPricingSectionProps) {
  const nextYear = currentYear + 1;

  return (
    <div className="space-y-6">
      {/* Section 1 : Année en cours (N) */}
      <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-4">
        <div className="flex items-center gap-2 border-b border-[#353535] pb-3">
          <Tag className="w-4 h-4 text-primary" />
          <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
            Grille des Tarifs Officiels ({currentYear})
          </h3>
        </div>
        <RatesInputsGrid rates={currentRates} onChange={onChangeCurrentRates} />
      </div>

      {/* Section 2 : Préinscriptions & Tarifs Année suivante (N+1) */}
      <div className="p-5 rounded-xl bg-surface border border-primary/30 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#353535] pb-3">
          <Tag className="w-4 h-4 text-primary" />
          <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
            Préinscriptions &amp; Tarifs ({nextYear})
          </h3>
        </div>

        <TreasuryPreregistrationToggle
          selectedYear={nextYear}
          preregistrationStartDate={nextPreregistrationStartDate}
          onChangeDate={onChangeNextPreregistrationDate}
        />

        <div className="pt-3 border-t border-[#353535]/70 space-y-3">
          <span className="text-[11px] font-mono uppercase text-foreground/60 block">
            Grille tarifaire de la saison {nextYear}
          </span>
          <RatesInputsGrid rates={nextRates} onChange={onChangeNextRates} />
        </div>
      </div>
    </div>
  );
}
