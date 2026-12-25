'use client';

import React from 'react';
import { Tag, CheckCircle2, Lock } from 'lucide-react';
import TreasuryPreregistrationToggle from './TreasuryPreregistrationToggle';

export interface YearBaseRates {
  priceWithFba: number;
  priceWithoutFba: number;
  fbaInsuranceFee: number;
  belgianChampionshipFee: number;
}

interface TreasuryPricingSectionProps {
  currentYear: number;
  activeYear: number;
  isSeasonSwitched: boolean;
  currentRates: YearBaseRates;
  onChangeCurrentRates: (rates: YearBaseRates) => void;
  nextRates: YearBaseRates;
  onChangeNextRates: (rates: YearBaseRates) => void;
  nextPreregistrationEnabled: boolean;
  onChangeNextPreregistrationEnabled: (enabled: boolean) => void;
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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs">
      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Cotisation + FBA fallback (€) :</label>
        <input
          type="number"
          min="0"
          step="0.50"
          value={rates.priceWithFba}
          onChange={(e) => onChange({ ...rates, priceWithFba: Math.max(0, Number(e.target.value)) })}
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Utilisé si aucun palier actif</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Cotisation Seule fallback (€) :</label>
        <input
          type="number"
          min="0"
          step="0.50"
          value={rates.priceWithoutFba}
          onChange={(e) => onChange({ ...rates, priceWithoutFba: Math.max(0, Number(e.target.value)) })}
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Licence FBA valide obligatoire</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Montant Assurance FBA (€) :</label>
        <input
          type="number"
          min="0"
          step="0.50"
          value={rates.fbaInsuranceFee}
          onChange={(e) => onChange({ ...rates, fbaInsuranceFee: Math.max(0, Number(e.target.value)) })}
          className="w-full bg-background border border-primary/40 rounded-lg px-3 py-2 text-primary focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Ajouté au base_fee des paliers</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-foreground/70 block">Championnat Belgique (€) :</label>
        <input
          type="number"
          min="0"
          step="0.50"
          value={rates.belgianChampionshipFee}
          onChange={(e) => onChange({ ...rates, belgianChampionshipFee: Math.max(0, Number(e.target.value)) })}
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-bold"
          required
        />
        <span className="text-[10px] text-foreground/45">Montant fixe, jamais remisé</span>
      </div>
    </div>
  );
}

export default function TreasuryPricingSection({
  currentYear,
  activeYear,
  isSeasonSwitched,
  currentRates,
  onChangeCurrentRates,
  nextRates,
  onChangeNextRates,
  nextPreregistrationEnabled,
  onChangeNextPreregistrationEnabled,
  nextPreregistrationStartDate,
  onChangeNextPreregistrationDate,
}: TreasuryPricingSectionProps) {
  const nextYear = currentYear + 1;

  return (
    <div className="space-y-6">
      {/* Bandeau d'état de la saison active */}
      <div className="p-4 rounded-xl bg-surface-dim border border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-xs">
        <div className="flex items-center gap-2 text-white">
          <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
          <span>
            Saison active : <strong className="text-primary">{activeYear}</strong>
          </span>
        </div>
        {isSeasonSwitched && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 border border-[#353535] text-foreground/70 text-[11px]">
            <Lock className="w-3 h-3" />
            {currentYear} clôturée pour les nouvelles inscriptions
          </span>
        )}
      </div>

      {/* Section 1 : Année en cours (N) */}
      <div className={`p-5 rounded-xl bg-surface border space-y-4 ${isSeasonSwitched ? 'border-[#353535] opacity-80' : 'border-primary/40'}`}>
        <div className="flex items-center justify-between gap-2 border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-primary" />
            <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
              Grille des Tarifs Officiels ({currentYear})
            </h3>
          </div>
          {isSeasonSwitched ? (
            <span className="text-[10px] font-mono uppercase text-foreground/50">Historique</span>
          ) : (
            <span className="text-[10px] font-mono uppercase text-green-400 font-bold">Active</span>
          )}
        </div>
        <RatesInputsGrid rates={currentRates} onChange={onChangeCurrentRates} />
      </div>

      {/* Section 2 : Préinscriptions & Tarifs Année suivante (N+1) */}
      <div className={`p-5 rounded-xl bg-surface border space-y-4 ${isSeasonSwitched ? 'border-primary/60' : 'border-primary/30'}`}>
        <div className="flex items-center justify-between gap-2 border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-primary" />
            <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
              Préinscriptions &amp; Tarifs ({nextYear})
            </h3>
          </div>
          {isSeasonSwitched && (
            <span className="text-[10px] font-mono uppercase text-green-400 font-bold">Active</span>
          )}
        </div>

        <TreasuryPreregistrationToggle
          selectedYear={nextYear}
          preregistrationEnabled={nextPreregistrationEnabled}
          preregistrationStartDate={nextPreregistrationStartDate}
          onChangeEnabled={onChangeNextPreregistrationEnabled}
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
