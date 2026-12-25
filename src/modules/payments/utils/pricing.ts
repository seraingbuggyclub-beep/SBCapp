import { MembershipPricing, PricingPeriodItem } from '@/types/models';

export type MembershipFormula = 'with_fba' | 'without_fba' | 'special';

export interface ActiveSeasonResolution {
  activePricing: MembershipPricing;
  activeYear: number;
  isSeasonSwitched: boolean;
  closedYear: number | null;
}

export interface MembershipCalculationInput {
  formula: MembershipFormula;
  specialRateId?: string | null;
  includesChampionship: boolean;
  today?: string;
}

export interface MembershipCalculationResult {
  base: number;
  clubBaseFee: number;
  fbaInsuranceFee: number;
  priceWithFba: number;
  priceWithoutFba: number;
  activePeriod: PricingPeriodItem | null;
  championship: number;
  discount: number;
  total: number;
  isDiscountInRange: boolean;
  isDiscountEligible: boolean;
  isDiscountActive: boolean;
}

export function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

// Bascule strictement sur N+1 si preregistration_enabled=true ET today >= start_date.
export function resolveActiveSeason(
  currentPricing: MembershipPricing,
  nextPricing: MembershipPricing,
  today: string = getTodayIso()
): ActiveSeasonResolution {
  const isEnabled = Boolean(nextPricing.preregistration_enabled);
  const startDate = nextPricing.preregistration_start_date;
  const isSeasonSwitched = Boolean(isEnabled && startDate && today >= startDate);
  if (isSeasonSwitched) {
    return { activePricing: nextPricing, activeYear: nextPricing.year, isSeasonSwitched: true, closedYear: currentPricing.year };
  }
  return { activePricing: currentPricing, activeYear: currentPricing.year, isSeasonSwitched: false, closedYear: null };
}

// Retourne le palier couvrant la date donnee, ou null (fallback).
export function resolveActivePeriod(
  pricing: MembershipPricing,
  today: string = getTodayIso()
): PricingPeriodItem | null {
  const periods = pricing.pricing_periods;
  if (!Array.isArray(periods) || periods.length === 0) return null;
  return periods.find((p) => Boolean(p.start_date) && Boolean(p.end_date) && today >= p.start_date && today <= p.end_date) ?? null;
}

// Tarifs effectifs : Sans FBA = base_fee, Avec FBA = base_fee + fba_insurance_fee.
export function resolveEffectiveRates(
  pricing: MembershipPricing,
  today: string = getTodayIso()
) {
  const activePeriod = resolveActivePeriod(pricing, today);
  const fbaInsuranceFee = Math.max(
    0,
    Number(
      pricing.fba_insurance_fee !== undefined && pricing.fba_insurance_fee !== null
        ? pricing.fba_insurance_fee
        : Math.max(0, Number(pricing.price_with_fba || 0) - Number(pricing.price_without_fba || 0))
    )
  );
  if (activePeriod) {
    const clubBaseFee = Math.max(0, Number(activePeriod.base_fee || 0));
    return {
      activePeriod,
      clubBaseFee: Number(clubBaseFee.toFixed(2)),
      fbaInsuranceFee: Number(fbaInsuranceFee.toFixed(2)),
      priceWithoutFba: Number(clubBaseFee.toFixed(2)),
      priceWithFba: Number((clubBaseFee + fbaInsuranceFee).toFixed(2)),
    };
  }
  const fallbackWithoutFba = Math.max(0, Number(pricing.price_without_fba || 0));
  const fallbackWithFba = Math.max(0, Number(pricing.price_with_fba || 0));
  return {
    activePeriod: null,
    clubBaseFee: Number(fallbackWithoutFba.toFixed(2)),
    fbaInsuranceFee: Number(fbaInsuranceFee.toFixed(2)),
    priceWithoutFba: Number(fallbackWithoutFba.toFixed(2)),
    priceWithFba: Number(fallbackWithFba.toFixed(2)),
  };
}

export function isSeasonalDiscountInRange(
  pricing: MembershipPricing,
  today: string = getTodayIso()
): boolean {
  if (!pricing.discount_enabled || Number(pricing.discount_amount || 0) <= 0) return false;
  return (!pricing.discount_start_date || today >= pricing.discount_start_date) && (!pricing.discount_end_date || today <= pricing.discount_end_date);
}

// Tarifs speciaux sur-mesure jamais eligibles a la reduction.
export function isFormulaEligibleForDiscount(
  pricing: MembershipPricing,
  formula: MembershipFormula
): boolean {
  if (formula === 'with_fba') return Boolean(pricing.discount_apply_to_fba_club ?? true);
  if (formula === 'without_fba') return Boolean(pricing.discount_apply_to_without_fba ?? false);
  return false;
}

// Source de verite unique (UI, server action, QR SEPA). Total >= 0, Championnat jamais remise.
export function calculateMembershipAmount(
  pricing: MembershipPricing,
  input: MembershipCalculationInput
): MembershipCalculationResult {
  const effective = resolveEffectiveRates(pricing, input.today);

  let eligiblePart = effective.priceWithFba;
  if (input.formula === 'without_fba') {
    eligiblePart = effective.priceWithoutFba;
  } else if (input.formula === 'special' && input.specialRateId) {
    const specialRate = pricing.special_rates.find((r) => r.id === input.specialRateId);
    eligiblePart = specialRate ? Math.max(0, Number(specialRate.amount || 0)) : 0;
  }

  const championship = input.includesChampionship
    ? Math.max(0, Number(pricing.belgian_championship_fee || 0))
    : 0;

  const isDiscountInRange = isSeasonalDiscountInRange(pricing, input.today);
  const isDiscountEligible = isFormulaEligibleForDiscount(pricing, input.formula);
  const isDiscountActive = isDiscountInRange && isDiscountEligible;

  const rawDiscount = isDiscountActive ? Math.max(0, Number(pricing.discount_amount || 0)) : 0;
  // Reduction appliquee uniquement sur la partie eligible (jamais sur le Championnat)
  const discount = Number(Math.max(0, Math.min(rawDiscount, eligiblePart)).toFixed(2));
  const total = Number(Math.max(0, eligiblePart - discount + championship).toFixed(2));

  return {
    base: Number(eligiblePart.toFixed(2)),
    clubBaseFee: effective.clubBaseFee,
    fbaInsuranceFee: effective.fbaInsuranceFee,
    priceWithFba: effective.priceWithFba,
    priceWithoutFba: effective.priceWithoutFba,
    activePeriod: effective.activePeriod,
    championship: Number(championship.toFixed(2)),
    discount,
    total,
    isDiscountInRange,
    isDiscountEligible,
    isDiscountActive,
  };
}
