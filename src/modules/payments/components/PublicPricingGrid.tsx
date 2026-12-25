import React from 'react';
import { Shield, Trophy, Tag, Sparkles, CheckCircle2 } from 'lucide-react';
import { MembershipPricing } from '@/types/models';
import { isSeasonalDiscountInRange, resolveEffectiveRates } from '../utils/pricing';

interface PublicPricingGridProps {
  pricing: MembershipPricing;
}

function getEligibleDiscountLabel(pricing: MembershipPricing): string {
  const applyFba = pricing.discount_apply_to_fba_club ?? true;
  const applyWithoutFba = pricing.discount_apply_to_without_fba ?? false;
  if (applyFba && applyWithoutFba) {
    return 'Valable sur Cotisation + Assurance FBA et Cotisation Seule (hors tarifs spéciaux).';
  }
  if (applyFba) {
    return 'Valable uniquement sur Cotisation + Assurance FBA (hors tarifs spéciaux).';
  }
  if (applyWithoutFba) {
    return 'Valable uniquement sur Cotisation Seule / Sans FBA (hors tarifs spéciaux).';
  }
  return 'Aucune formule actuellement éligible à cette réduction.';
}

export default function PublicPricingGrid({ pricing }: PublicPricingGridProps) {
  const discountActive = isSeasonalDiscountInRange(pricing);
  const eligibleLabel = getEligibleDiscountLabel(pricing);
  const effectiveRates = resolveEffectiveRates(pricing);

  return (
    <div className="space-y-6">
      {discountActive && (
        <div className="p-4 rounded-xl bg-primary/15 border border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-primary">
            <Sparkles className="w-5 h-5 shrink-0" />
            <div className="font-mono text-xs">
              <strong className="uppercase block text-sm">{pricing.discount_label}</strong>
              <span className="text-foreground/80">
                {eligibleLabel}
              </span>
            </div>
          </div>
          <span className="font-anybody font-black text-xl text-primary sport-skew shrink-0">
            -{pricing.discount_amount.toFixed(2)} €
          </span>
        </div>
      )}

      {/* Formules principales */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Avec Assurance FBA */}
        <div className="premium-card p-6 rounded-2xl border-2 border-primary/60 flex flex-col justify-between gap-5 relative overflow-hidden">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-primary text-black font-anybody font-black text-[10px] uppercase tracking-wider">
                <Shield className="w-3.5 h-3.5" />
                Formule Complète
              </span>
              <span className="text-[10px] font-mono uppercase text-primary font-bold">Recommandée</span>
            </div>
            <h2 className="font-anybody font-black text-2xl uppercase text-white sport-skew">
              Cotisation + Assurance FBA
            </h2>
            <p className="text-xs font-mono text-foreground/70 leading-relaxed">
              Inclut l&apos;accès permanent aux pistes du Seraing Buggy Club et la couverture officielle par l&apos;assurance FBA via le club.
            </p>
            <ul className="space-y-1.5 pt-2 text-xs font-mono text-foreground/80">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Accès piste illimité (code portail &amp; Pass Pilote QR)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Licence &amp; assurance FBA gérées par le SBC</span>
              </li>
            </ul>
          </div>
          <div className="pt-4 border-t border-[#353535] flex items-baseline justify-between">
            <span className="text-xs font-mono text-foreground/50 uppercase">Saison {pricing.year}</span>
            <span className="font-anybody font-black text-3xl text-primary sport-skew">
              {effectiveRates.priceWithFba.toFixed(2)} €
            </span>
          </div>
        </div>

        {/* Sans FBA */}
        <div className="premium-card p-6 rounded-2xl border border-[#353535] flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-high border border-[#353535] text-white font-anybody font-bold text-[10px] uppercase tracking-wider">
                Pilote déjà licencié
              </span>
            </div>
            <h2 className="font-anybody font-black text-2xl uppercase text-white sport-skew">
              Cotisation Seule (Sans FBA)
            </h2>
            <p className="text-xs font-mono text-foreground/70 leading-relaxed">
              Réservée aux pilotes disposant déjà d&apos;une licence et assurance FBA valide via un autre club belge affilié.
            </p>
            <ul className="space-y-1.5 pt-2 text-xs font-mono text-foreground/80">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Numéro de licence FBA valide obligatoire</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Contrôle automatique &amp; vérification par le comité</span>
              </li>
            </ul>
          </div>
          <div className="pt-4 border-t border-[#353535] flex items-baseline justify-between">
            <span className="text-xs font-mono text-foreground/50 uppercase">Saison {pricing.year}</span>
            <span className="font-anybody font-black text-3xl text-white sport-skew">
              {effectiveRates.priceWithoutFba.toFixed(2)} €
            </span>
          </div>
        </div>
      </div>

      {/* Options & Tarifs spéciaux */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl bg-surface border border-[#353535] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-yellow-400">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-anybody font-bold text-sm uppercase text-white">
                Option Championnat de Belgique
              </h3>
              <p className="text-[11px] font-mono text-foreground/60">
                Inscription officielle au classement national FBA
              </p>
            </div>
          </div>
          <span className="font-anybody font-black text-lg text-yellow-400 shrink-0">
            +{pricing.belgian_championship_fee.toFixed(2)} €
          </span>
        </div>

        {pricing.special_rates.length > 0 && (
          <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-3">
            <div className="flex items-center gap-2 text-white font-anybody font-bold text-sm uppercase">
              <Tag className="w-4 h-4 text-primary" />
              <span>Tarifs Spéciaux Sur-Mesure</span>
            </div>
            <div className="space-y-2">
              {pricing.special_rates.map((rate) => (
                <div key={rate.id} className="flex items-center justify-between text-xs font-mono border-b border-[#292929] last:border-0 pb-1.5 last:pb-0">
                  <div>
                    <span className="text-white font-bold">{rate.label}</span>
                    {rate.description && (
                      <span className="block text-[10px] text-foreground/55">{rate.description}</span>
                    )}
                  </div>
                  <span className="text-primary font-bold shrink-0">{rate.amount.toFixed(2)} €</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
