'use client';

import React from 'react';
import { CalendarRange, Plus, Trash2, CheckCircle2, Info } from 'lucide-react';
import { PricingPeriodItem } from '@/types/models';
import { getTodayIso } from '@/modules/payments/utils/pricing';

interface TreasuryPricingPeriodsSectionProps {
  year: number;
  fbaInsuranceFee: number;
  periods: PricingPeriodItem[];
  onChangePeriods: (periods: PricingPeriodItem[]) => void;
}

export default function TreasuryPricingPeriodsSection({
  year,
  fbaInsuranceFee,
  periods,
  onChangePeriods,
}: TreasuryPricingPeriodsSectionProps) {
  const today = getTodayIso();
  const safeFbaFee = Math.max(0, Number(fbaInsuranceFee || 0));

  const handleAddPeriod = () => {
    const newPeriod: PricingPeriodItem = {
      id: `period-${Date.now()}`,
      label: '',
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      base_fee: 80,
    };
    onChangePeriods([...periods, newPeriod]);
  };

  const handleRemovePeriod = (id: string) => {
    onChangePeriods(periods.filter((p) => p.id !== id));
  };

  const handleUpdatePeriod = (
    id: string,
    field: keyof PricingPeriodItem,
    value: string | number
  ) => {
    onChangePeriods(
      periods.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  return (
    <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#353535] pb-3">
        <div className="flex items-center gap-2">
          <CalendarRange className="w-4 h-4 text-primary" />
          <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
            Paliers Tarifaires Programmables ({year})
          </h3>
        </div>

        <button
          type="button"
          onClick={handleAddPeriod}
          className="px-3 py-1.5 rounded-lg bg-surface-high hover:bg-surface border border-[#353535] text-xs font-mono text-primary hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Ajouter une période</span>
        </button>
      </div>

      <div className="flex items-start gap-2 text-[11px] font-mono text-foreground/60">
        <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
        <span>
          Saisissez la cotisation club seule (hors FBA). L&apos;assurance FBA ({safeFbaFee.toFixed(2)} €) s&apos;ajoute automatiquement pour la formule Avec FBA.
        </span>
      </div>

      {periods.length === 0 ? (
        <p className="text-foreground/40 text-xs font-mono py-2">
          Aucun palier programmé pour {year}. Le tarif de base de la saison s&apos;applique toute l&apos;année.
        </p>
      ) : (
        <div className="space-y-3 font-mono text-xs">
          {periods.map((period) => {
            const isActive =
              Boolean(period.start_date) &&
              Boolean(period.end_date) &&
              today >= period.start_date &&
              today <= period.end_date;
            const withoutFba = Math.max(0, Number(period.base_fee || 0));
            const withFba = withoutFba + safeFbaFee;

            return (
              <div
                key={period.id}
                className={`p-3.5 rounded-xl bg-background border space-y-3 ${
                  isActive ? 'border-primary/60' : 'border-[#353535]'
                }`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="text-[9px] text-foreground/45 uppercase block mb-1">
                      Libellé (optionnel)
                    </label>
                    <input spellCheck={true} lang="fr"
                      type="text"
                      value={period.label || ''}
                      onChange={(e) => handleUpdatePeriod(period.id, 'label', e.target.value)}
                      placeholder="Ex: Janvier - Juin"
                      className="w-full bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="text-[9px] text-foreground/45 uppercase block mb-1">
                      Du
                    </label>
                    <input
                      type="date"
                      value={period.start_date}
                      onChange={(e) => handleUpdatePeriod(period.id, 'start_date', e.target.value)}
                      className="w-full bg-surface border border-[#353535] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
                      required
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="text-[9px] text-foreground/45 uppercase block mb-1">
                      Au
                    </label>
                    <input
                      type="date"
                      value={period.end_date}
                      onChange={(e) => handleUpdatePeriod(period.id, 'end_date', e.target.value)}
                      className="w-full bg-surface border border-[#353535] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
                      required
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[9px] text-foreground/45 uppercase block mb-1">
                      Base club (€)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.50"
                      value={period.base_fee}
                      onChange={(e) =>
                        handleUpdatePeriod(period.id, 'base_fee', Math.max(0, Number(e.target.value)))
                      }
                      className="w-full bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-primary font-bold"
                      required
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemovePeriod(period.id)}
                      className="p-2 rounded bg-surface hover:bg-secondary/20 text-foreground/40 hover:text-secondary transition-colors cursor-pointer"
                      title="Supprimer ce palier"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#353535]/60 text-[11px]">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-foreground/70">
                      Sans FBA : <strong className="text-white">{withoutFba.toFixed(2)} €</strong>
                    </span>
                    <span className="text-foreground/70">
                      Avec FBA : <strong className="text-primary">{withFba.toFixed(2)} €</strong>
                    </span>
                  </div>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/15 border border-primary/40 text-primary text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Palier actif aujourd&apos;hui
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
